import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { normalizeCameroonPhone } from '../../../shared/phone.js';
import { deliveryDefaults, safeAgent } from './deliveryPolicy.js';

export async function config(tx = prisma) {
  const settings = await tx.appSettings.findUnique({ where: { id: 'default' } });
  return { ...deliveryDefaults, ...settings?.deliveryConfig };
}
export const audit = (tx, actorId, action, resourceId, details = {}) => tx.deliveryAudit.create({ data: { actorId, action, resourceId, details } });
export async function issueInvitation(tx, id, actorId) {
  const settings = await config(tx);
  const activationCode = crypto.randomBytes(12).toString('hex').toUpperCase();
  const activationHash = await bcrypt.hash(activationCode, 12);
  const activationExpiresAt = new Date(Date.now() + settings.activationHours * 3600000);
  const agent = await tx.deliveryAgent.update({ where: { id }, data: { activationHash, activationExpiresAt, activationAttempts: 0, sessionVersion: { increment: 1 }, accountStatus: 'INVITED', status: 'OFFLINE' } });
  await audit(tx, actorId, 'INVITATION_ISSUED', id);
  return { agent: safeAgent(agent), activationCode, expiresAt: activationExpiresAt };
}
async function findAgent(identifier) {
  const value = String(identifier || '').trim();
  if (!value || value.length > 80) throw new ApiError(401, 'Invalid credentials');
  const phone = normalizeCameroonPhone(value);
  const agents = await prisma.deliveryAgent.findMany({ where: { OR: [{ code: value.toUpperCase() }, ...(phone ? [{ phone }] : [])] }, take: 2, include: { user: { include: { role: true } } } });
  if (agents.length !== 1) throw new ApiError(401, 'Invalid credentials');
  return agents[0];
}
export function session(agent) {
  return { token: jwt.sign({ sub: agent.userId, role: 'DELIVERY_AGENT', agentId: agent.id, version: agent.sessionVersion }, env.jwtSecret, { expiresIn: '12h' }), agent: safeAgent(agent) };
}
export async function activate(input) {
  if (typeof input.password !== 'string' || input.password.length < 10 || input.password.length > 72) throw new ApiError(422, 'Use a password between 10 and 72 characters');
  const found = await findAgent(input.identifier);
  const passwordHash = await bcrypt.hash(input.password, 12);
  const result = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "DeliveryAgent" WHERE id = ${found.id} FOR UPDATE`;
    const agent = await tx.deliveryAgent.findUnique({ where: { id: found.id } });
    if (agent.accountStatus !== 'INVITED' || !agent.activationHash || agent.activationAttempts >= 5 || !agent.activationExpiresAt || agent.activationExpiresAt <= new Date()) return null;
    if (!(await bcrypt.compare(String(input.activationCode || '').toUpperCase(), agent.activationHash))) {
      await tx.deliveryAgent.update({ where: { id: agent.id }, data: { activationAttempts: { increment: 1 } } });
      return null;
    }
    const role = await tx.role.upsert({ where: { name: 'DELIVERY_AGENT' }, create: { name: 'DELIVERY_AGENT', permissions: [] }, update: {} });
    const user = agent.userId
      ? await tx.user.update({ where: { id: agent.userId }, data: { passwordHash, status: 'ACTIVE' } })
      : await tx.user.create({ data: { name: agent.name, email: `delivery-${agent.id}@accounts.chopasap.invalid`, passwordHash, roleId: role.id } });
    const updated = await tx.deliveryAgent.update({ where: { id: agent.id }, data: { userId: user.id, accountStatus: 'ACTIVE', activationHash: null, activationExpiresAt: null, activationAttempts: 0, sessionVersion: { increment: 1 } } });
    await audit(tx, user.id, 'ACCOUNT_ACTIVATED', agent.id);
    return updated;
  });
  if (!result) throw new ApiError(401, 'Invalid, expired or used activation code');
  return session(result);
}
export async function login(input) {
  const agent = await findAgent(input.identifier);
  if (agent.accountStatus !== 'ACTIVE' || agent.user?.status !== 'ACTIVE' || typeof input.password !== 'string' || !(await bcrypt.compare(input.password, agent.user.passwordHash))) throw new ApiError(401, 'Invalid credentials or inactive account');
  return session(agent);
}
export async function authenticateAgent(req, _res, next) {
  try {
    const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
    const payload = jwt.verify(token, env.jwtSecret);
    if (payload.role !== 'DELIVERY_AGENT' || !payload.agentId) throw new Error('Wrong role');
    const agent = await prisma.deliveryAgent.findUnique({ where: { id: payload.agentId }, include: { user: true } });
    if (!agent || agent.userId !== payload.sub || agent.user?.status !== 'ACTIVE' || agent.accountStatus !== 'ACTIVE' || agent.sessionVersion !== payload.version) throw new Error('Inactive session');
    if (req.params.code && req.params.code.toUpperCase() !== agent.code) throw new Error('Wrong agent');
    req.agent = agent;
    next();
  } catch { next(new ApiError(401, 'Delivery partner sign-in required')); }
}
