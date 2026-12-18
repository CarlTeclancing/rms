import crypto from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/apiError.js';
import { asyncHandler as wrap } from '../utils/asyncHandler.js';
import { normalizeCameroonPhone } from '../../../shared/phone.js';
import { activate, login, issueInvitation, config, audit } from '../services/deliveryAccess.service.js';
import { safeAgent, agentOrder, terminal, coordinate, money, dateRange, dayStart, deliveryDefaults } from '../services/deliveryPolicy.js';
import { assign, transition, createBatch, ownedOrder, lockAgent, lockOrder, ledgerTotals, orderInclude, notifyAgent } from '../services/deliveryOperations.service.js';
import { createOrderTrackingEvent } from './public.controller.js';
import { emitOrderUpdate } from '../services/realtime.service.js';

const paging = req => ({ take: 30, skip: Math.max(0, Math.min(10000, Number.parseInt(req.query.offset, 10) || 0)) });
const actor = req => req.user?.id || req.agent.userId;
export const activateAgent = wrap(async (req, res) => res.json(await activate(req.body)));
export const loginAgent = wrap(async (req, res) => res.json(await login(req.body)));
export const me = wrap(async (req, res) => res.json({ agent: safeAgent(req.agent) }));
export const logout = wrap(async (req, res) => {
  await prisma.deliveryAgent.update({ where: { id: req.agent.id }, data: { sessionVersion: { increment: 1 }, status: 'OFFLINE' } });
  res.json({ success: true });
});
export const agents = wrap(async (req, res) => {
  const rows = await prisma.deliveryAgent.findMany({ orderBy: { name: 'asc' }, ...paging(req) });
  res.json({ items: rows.map(safeAgent), nextOffset: rows.length === 30 ? paging(req).skip + 30 : null });
});
function agentData(input) {
  const data = {};
  for (const key of ['name', 'email', 'residentialArea', 'emergencyContact', 'vehicleInfo', 'photoUrl']) if (input[key] !== undefined) {
    if (typeof input[key] !== 'string' || input[key].length > 500) throw new ApiError(422, `Invalid ${key}`);
    data[key] = input[key].trim();
  }
  if (input.phone !== undefined) {
    data.phone = normalizeCameroonPhone(input.phone);
    if (!data.phone) throw new ApiError(422, 'A valid Cameroon phone number is required');
  }
  if (input.employmentType !== undefined) {
    if (!['FULL_TIME', 'PART_TIME', 'INDEPENDENT', 'TEMPORARY'].includes(input.employmentType)) throw new ApiError(422, 'Invalid employment type');
    data.employmentType = input.employmentType;
  }
  if (input.zones !== undefined) {
    if (!Array.isArray(input.zones) || input.zones.length > 30 || input.zones.some(z => typeof z !== 'string' || !z.trim() || z.length > 100)) throw new ApiError(422, 'Invalid zones');
    data.zones = [...new Set(input.zones)];
  }
  if (input.capacity !== undefined) {
    if (!Number.isInteger(Number(input.capacity)) || input.capacity < 1 || input.capacity > 100) throw new ApiError(422, 'Capacity must be 1–100');
    data.capacity = Number(input.capacity);
  }
  if (input.compensationPerDelivery !== undefined) data.compensationPerDelivery = money(input.compensationPerDelivery);
  return data;
}
export const createAgent = wrap(async (req, res) => {
  const data = agentData(req.body);
  if (!data.name || !data.phone) throw new ApiError(422, 'Name and phone are required');
  const result = await prisma.$transaction(async tx => {
    const code = String(req.body.code || `DRV-${crypto.randomBytes(5).toString('hex')}`).trim().toUpperCase();
    if (!/^[A-Z0-9-]{3,24}$/.test(code)) throw new ApiError(422, 'Invalid reference');
    const agent = await tx.deliveryAgent.create({ data: { ...data, code, status: 'OFFLINE' } });
    return issueInvitation(tx, agent.id, actor(req));
  }, { timeout: 20000 });
  res.status(201).json(result);
});
export const updateAgent = wrap(async (req, res) => {
  const data = agentData(req.body);
  if (req.body.accountStatus !== undefined) {
    if (!['ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED'].includes(req.body.accountStatus)) throw new ApiError(422, 'Invalid account status');
    data.accountStatus = req.body.accountStatus;
    data.sessionVersion = { increment: 1 };
    data.status = 'OFFLINE';
  }
  const agent = await prisma.$transaction(async tx => {
    const current = await lockAgent(tx, req.params.id);
    if (data.accountStatus === 'ACTIVE' && !current.userId) throw new ApiError(409, 'Agent must activate their account first');
    const updated = await tx.deliveryAgent.update({ where: { id: current.id }, data });
    await audit(tx, actor(req), 'AGENT_UPDATED', current.id, { fields: Object.keys(data), accountStatus: updated.accountStatus });
    return updated;
  });
  res.json(safeAgent(agent));
});
export const invitation = wrap(async (req, res) => res.json(await prisma.$transaction(async tx => {
  const agent = await lockAgent(tx, req.params.id);
  if (['SUSPENDED', 'ARCHIVED'].includes(agent.accountStatus)) throw new ApiError(409, 'Restore the account before issuing an invitation');
  return issueInvitation(tx, agent.id, actor(req));
}, { timeout: 20000 })));
export const availability = wrap(async (req, res) => {
  if (!['ONLINE', 'OFFLINE'].includes(req.body.status)) throw new ApiError(422, 'Choose ONLINE or OFFLINE');
  res.json({ agent: safeAgent(await prisma.deliveryAgent.update({ where: { id: req.agent.id }, data: { status: req.body.status, lastSeenAt: new Date() } })) });
});
export const assignments = wrap(async (req, res) => {
  const where = { ...(req.agent ? { deliveryAgentId: req.agent.id } : {}), ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.zone ? { zone: String(req.query.zone) } : {}) };
  if (req.query.history === 'true') where.status = { in: terminal };
  if (req.query.active === 'true') where.status = { notIn: terminal };
  const rows = await prisma.onlineOrder.findMany({ where, orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }], include: orderInclude, ...paging(req) });
  res.json({ agent: req.agent ? safeAgent(req.agent) : undefined, items: rows.map(agentOrder), nextOffset: rows.length === 30 ? paging(req).skip + 30 : null });
});
export const dashboard = wrap(async (req, res) => {
  const agentId = req.agent?.id;
  const where = agentId ? { deliveryAgentId: agentId } : {};
  const since = dayStart();
  const [groups, daily, ledger, notifications, settings, agentsByStatus] = await Promise.all([
    prisma.onlineOrder.groupBy({ by: ['status'], where, _count: { _all: true } }),
    prisma.onlineOrder.count({ where: { ...where, status: 'DELIVERED', driverDeliveredAt: { gte: since } } }),
    agentId ? ledgerTotals(prisma, agentId) : prisma.deliveryLedger.groupBy({ by: ['type'], _sum: { amount: true } }),
    prisma.notification.findMany({ where: agentId ? { agentId } : { agentId: { not: null } }, orderBy: { createdAt: 'desc' }, take: 10 }),
    config(), agentId ? [] : prisma.deliveryAgent.groupBy({ by: ['status', 'accountStatus'], _count: { _all: true } })
  ]);
  const earningsToday = await prisma.deliveryLedger.aggregate({ where: { ...(agentId ? { agentId } : {}), type: 'EARNING', createdAt: { gte: since } }, _sum: { amount: true } });
  res.json({ agent: req.agent ? safeAgent(req.agent) : undefined, counts: Object.fromEntries(groups.map(g => [g.status, g._count._all])), completedToday: daily, earningsToday: Number(earningsToday._sum.amount || 0), ledger, notifications, settings, agentsByStatus });
});
export const dispatch = wrap(async (req, res) => {
  let agentId = req.body.agentId || req.body.deliveryAgentId;
  if (!agentId) {
    const found = await prisma.deliveryAgent.findUnique({ where: { code: String(req.body.lookup || req.body.code || '').trim().toUpperCase() } });
    if (!found) throw new ApiError(404, 'Use the exact agent reference');
    agentId = found.id;
  }
  const order = await prisma.$transaction(tx => assign(tx, req.params.id || req.body.orderId, agentId, actor(req), req.body), { timeout: 20000 });
  emitOrderUpdate(order);
  res.json(agentOrder(order));
});
export const changeStatus = wrap(async (req, res) => {
  const next = req.path.endsWith('/accept') ? 'DRIVER_TO_RESTAURANT' : req.path.endsWith('/deliver') ? 'DELIVERED' : req.body.status;
  const order = await transition(req.agent.id, req.params.id, next, req.body);
  emitOrderUpdate(order);
  res.json(agentOrder(order));
});
export const decline = wrap(async (req, res) => {
  if (!String(req.body.reason || '').trim()) throw new ApiError(422, 'A reason is required');
  const order = await prisma.$transaction(async tx => {
    const { order } = await ownedOrder(tx, req.params.id, req.agent.id);
    if (order.status !== 'DRIVER_ASSIGNED' || order.batchId) throw new ApiError(409, 'Contact dispatch for this assignment');
    const updated = await tx.onlineOrder.update({ where: { id: order.id }, data: { deliveryAgentId: null, driverName: null, driverPhone: null, driverPhotoUrl: null, deliveryPin: null, status: order.kitchenReadyAt ? 'READY' : 'PREPARING', assignmentDeadline: null } });
    await audit(tx, actor(req), 'ASSIGNMENT_DECLINED', order.id, { reason: req.body.reason });
    await createOrderTrackingEvent(tx, updated, updated.status, { message: 'Dispatch is finding another delivery partner.' });
    return updated;
  });
  emitOrderUpdate(order); res.json({ success: true });
});
export const location = wrap(async (req, res) => {
  const latitude = coordinate(req.body.latitude, -90, 90), longitude = coordinate(req.body.longitude, -180, 180);
  const settings = await config();
  if (!settings.trackingEnabled) throw new ApiError(409, 'Location tracking is disabled');
  const order = await prisma.$transaction(async tx => {
    const { agent, order } = await ownedOrder(tx, req.params.id, req.agent.id);
    if (!order.driverAcceptedAt || terminal.includes(order.status)) throw new ApiError(409, 'Tracking requires an active accepted delivery');
    if (agent.lastSeenAt && Date.now() - +agent.lastSeenAt < settings.locationSeconds * 1000) return order;
    await tx.deliveryAgent.update({ where: { id: agent.id }, data: { latitude, longitude, lastSeenAt: new Date() } });
    return tx.onlineOrder.update({ where: { id: order.id }, data: { driverLatitude: latitude, driverLongitude: longitude, trackingUpdatedAt: new Date() } });
  });
  emitOrderUpdate(order); res.json(agentOrder(order));
});
export const schedule = wrap(async (req, res) => {
  const agentId = req.agent?.id || req.query.agentId;
  const filter = agentId ? { agentId } : {};
  const since = req.query.from ? new Date(req.query.from) : dayStart();
  if (!Number.isFinite(+since)) throw new ApiError(422, 'Invalid date');
  const until = new Date(+since + 31 * 86400000);
  const [shifts, batches, orders] = await Promise.all([
    prisma.deliveryShift.findMany({ where: { ...filter, endsAt: { gte: since }, startsAt: { lte: until } }, orderBy: { startsAt: 'asc' }, take: 100 }),
    prisma.deliveryBatch.findMany({ where: { ...filter, scheduledAt: { gte: since, lte: until } }, include: { orders: { select: { id: true, orderNo: true, status: true, stopPosition: true, packageCount: true } } }, orderBy: { scheduledAt: 'asc' }, take: 100 }),
    prisma.onlineOrder.findMany({ where: { ...(agentId ? { deliveryAgentId: agentId } : {}), scheduledAt: { gte: since, lte: until } }, orderBy: { scheduledAt: 'asc' }, take: 100 })
  ]);
  res.json({ timezone: 'Africa/Douala', shifts, batches, orders: orders.map(agentOrder) });
});
export const shift = wrap(async (req, res) => {
  const { startsAt, endsAt } = dateRange(req.body.startsAt, req.body.endsAt);
  if (+endsAt - +startsAt > 16 * 3600000 || !req.body.zone) throw new ApiError(422, 'A zone and shift of at most 16 hours are required');
  const row = await prisma.$transaction(async tx => {
    const agent = await lockAgent(tx, req.body.agentId);
    if (agent.zones.length && !agent.zones.includes(req.body.zone)) throw new ApiError(409, 'Zone is not assigned to agent');
    if (await tx.deliveryShift.findFirst({ where: { agentId: agent.id, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } })) throw new ApiError(409, 'Shift overlaps an existing shift');
    const shift = await tx.deliveryShift.create({ data: { agentId: agent.id, startsAt, endsAt, zone: req.body.zone } });
    await audit(tx, actor(req), 'SHIFT_CREATED', shift.id);
    await notifyAgent(tx, agent.id, null, 'Working schedule updated');
    return shift;
  }); res.status(201).json(row);
});
export const batch = wrap(async (req, res) => res.status(201).json(await createBatch(req.body, actor(req))));
export const ledger = wrap(async (req, res) => {
  const agentId = req.agent?.id || req.query.agentId;
  if (!agentId) throw new ApiError(422, 'Select an agent');
  const [totals, items] = await Promise.all([ledgerTotals(prisma, agentId), prisma.deliveryLedger.findMany({ where: { agentId }, orderBy: { createdAt: 'desc' }, ...paging(req) })]);
  res.json({ totals, items, nextOffset: items.length === 30 ? paging(req).skip + 30 : null });
});
export const recordFinance = wrap(async (req, res) => {
  const amount = money(req.body.amount), type = req.body.type;
  if (!['SETTLEMENT', 'CASH_REMITTANCE'].includes(type) || !amount || !/^[a-zA-Z0-9_-]{8,80}$/.test(req.body.reference || '') || !String(req.body.paymentReference || '').trim()) throw new ApiError(422, 'Type, amount, unique reference and payment receipt reference are required');
  const result = await prisma.$transaction(async tx => {
    const agent = await lockAgent(tx, req.body.agentId);
    const reference = `${type}:${req.body.reference}`;
    const existing = await tx.deliveryLedger.findUnique({ where: { reference } });
    if (existing) {
      if (existing.agentId !== agent.id || Number(existing.amount) !== amount) throw new ApiError(409, 'Reference already used for another transaction');
      return existing;
    }
    const totals = await ledgerTotals(tx, agent.id);
    if (amount > (type === 'SETTLEMENT' ? totals.balance : totals.outstandingCash)) throw new ApiError(409, 'Amount exceeds outstanding balance');
    const entry = await tx.deliveryLedger.create({ data: { agentId: agent.id, reference, type, amount, actorId: actor(req), metadata: { paymentReference: req.body.paymentReference, method: req.body.method || 'CASH' } } });
    await audit(tx, actor(req), type, entry.id);
    await notifyAgent(tx, agent.id, null, type === 'SETTLEMENT' ? 'Settlement recorded' : 'Cash remittance reconciled');
    return entry;
  }); res.status(201).json(result);
});
export const reportIssue = wrap(async (req, res) => {
  if (!['CUSTOMER_UNAVAILABLE', 'ADDRESS', 'KITCHEN_DELAY', 'PACKAGE', 'VEHICLE', 'WEATHER', 'PAYMENT', 'SAFETY', 'OTHER'].includes(req.body.category) || typeof req.body.description !== 'string' || req.body.description.trim().length < 5 || req.body.description.length > 2000) throw new ApiError(422, 'Choose a category and describe the incident');
  const result = await prisma.$transaction(async tx => {
    const { order } = await ownedOrder(tx, req.params.id, req.agent.id);
    if (terminal.includes(order.status)) throw new ApiError(409, 'Delivery is closed');
    const incident = await tx.deliveryIncident.create({ data: { agentId: req.agent.id, orderId: order.id, category: req.body.category, description: req.body.description.trim() } });
    await audit(tx, actor(req), 'INCIDENT_REPORTED', order.id, { incidentId: incident.id });
    return incident;
  }); res.status(201).json(result);
});
export const incidents = wrap(async (req, res) => res.json({ items: await prisma.deliveryIncident.findMany({ where: req.agent ? { agentId: req.agent.id } : {}, orderBy: { createdAt: 'desc' }, ...paging(req) }) }));
export const resolveIncident = wrap(async (req, res) => {
  if (!String(req.body.resolution || '').trim()) throw new ApiError(422, 'Resolution is required');
  const incident = await prisma.$transaction(async tx => {
    const result = await tx.deliveryIncident.update({ where: { id: req.params.id }, data: { resolution: req.body.resolution, resolvedBy: actor(req), resolvedAt: new Date() } });
    await audit(tx, actor(req), 'INCIDENT_RESOLVED', result.id);
    await notifyAgent(tx, result.agentId, null, 'Incident resolved', req.body.resolution);
    return result;
  }); res.json(incident);
});
export const payment = wrap(async (req, res) => {
  const status = req.body.paymentStatus;
  if (!['PREPAID', 'COD'].includes(status)) throw new ApiError(422, 'Select prepaid or cash on delivery');
  const order = await prisma.$transaction(async tx => {
    const order = await lockOrder(tx, req.params.id);
    if (terminal.includes(order.status) || order.driverAcceptedAt) throw new ApiError(409, 'Payment terms are locked after acceptance');
    const cashDue = status === 'COD' ? Number(order.total) : 0;
    if (order.subscriptionReference && cashDue) throw new ApiError(422, 'Subscription deliveries are prepaid');
    if (status === 'PREPAID' && !String(req.body.paymentReference || '').trim()) throw new ApiError(422, 'Payment receipt reference is required');
    const updated = await tx.onlineOrder.update({ where: { id: order.id }, data: { paymentStatus: status, cashDue } });
    await audit(tx, actor(req), 'PAYMENT_TERMS_CONFIRMED', order.id, { status, cashDue, reference: req.body.paymentReference || null });
    return updated;
  }); res.json(agentOrder(order));
});
export const settings = wrap(async (_req, res) => res.json(await config()));
export const updateSettings = wrap(async (req, res) => {
  const data = {};
  for (const [key, value] of Object.entries(req.body)) {
    if (!Object.hasOwn(deliveryDefaults, key)) throw new ApiError(422, `Unknown setting: ${key}`);
    if (typeof value !== typeof deliveryDefaults[key]) throw new ApiError(422, `Invalid ${key}`);
    if (typeof value === 'number' && (!Number.isInteger(value) || value < 1 || value > 1000000)) throw new ApiError(422, `Invalid ${key}`);
    if (['automaticDispatch', 'subscriptionEnabled'].includes(key) && value) throw new ApiError(409, 'This integration is not enabled');
    data[key] = value;
  }
  await prisma.$transaction(async tx => {
    const deliveryConfig = { ...await config(tx), ...data };
    await tx.appSettings.upsert({ where: { id: 'default' }, create: { deliveryConfig }, update: { deliveryConfig } });
    await audit(tx, actor(req), 'SETTINGS_UPDATED', 'delivery', data);
  }); res.json(await config());
});
