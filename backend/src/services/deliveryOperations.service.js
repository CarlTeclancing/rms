import crypto from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/apiError.js';
import { settleOrderLoyalty } from './loyalty.service.js';
import { config, audit } from './deliveryAccess.service.js';
import { terminal, assertTransition, agentOrder, money, dateRange } from './deliveryPolicy.js';
import { createOrderTrackingEvent } from '../controllers/public.controller.js';
import { recordChopPassDelivery } from './chopPass.service.js';

export const orderInclude = { items: { include: { menuItem: true } }, trackingEvents: { orderBy: { createdAt: 'asc' } } };
export async function lockAgent(tx, id) {
  await tx.$queryRaw`SELECT id FROM "DeliveryAgent" WHERE id = ${id} FOR UPDATE`;
  const agent = await tx.deliveryAgent.findUnique({ where: { id } });
  if (!agent) throw new ApiError(404, 'Agent not found');
  return agent;
}
export async function lockOrder(tx, id) {
  await tx.$queryRaw`SELECT id FROM "OnlineOrder" WHERE id = ${id} FOR UPDATE`;
  const order = await tx.onlineOrder.findUnique({ where: { id } });
  if (!order) throw new ApiError(404, 'Order not found');
  return order;
}
export async function ownedOrder(tx, id, agentId) {
  const agent = await lockAgent(tx, agentId);
  if (agent.accountStatus !== 'ACTIVE') throw new ApiError(403, 'Agent account is inactive');
  const order = await lockOrder(tx, id);
  if (order.deliveryAgentId !== agentId) throw new ApiError(404, 'Assigned delivery not found');
  return { agent, order };
}
export async function notifyAgent(tx, agentId, order, title, body = title) {
  return tx.notification.create({ data: { agentId, onlineOrderId: order?.id, title, body, category: 'ORDERS', channel: 'IN_APP', deliveredAt: new Date(), deepLink: order ? `delivery:${order.id}` : 'delivery:home' } });
}
export async function ledgerTotals(tx, agentId) {
  const rows = await tx.deliveryLedger.groupBy({ by: ['type'], where: { agentId }, _sum: { amount: true } });
  const sums = Object.fromEntries(rows.map(r => [r.type, Number(r._sum.amount || 0)]));
  return { ...sums, balance: (sums.EARNING || 0) + (sums.ADJUSTMENT || 0) - (sums.SETTLEMENT || 0), outstandingCash: (sums.CASH_COLLECTION || 0) - (sums.CASH_REMITTANCE || 0) };
}
export async function assign(tx, orderId, agentId, actorId, input = {}) {
  const agent = await lockAgent(tx, agentId);
  const order = await lockOrder(tx, orderId);
  if (order.chopPassPlanId) throw new ApiError(409, 'ChopPass purchase orders are not dispatched');
  const settings = await config(tx);
  if (!settings.newAssignments) throw new ApiError(409, 'New assignments are disabled');
  if (agent.accountStatus !== 'ACTIVE') throw new ApiError(409, 'Activate the agent before dispatch');
  if (terminal.includes(order.status) || order.driverAcceptedAt) throw new ApiError(409, 'This delivery cannot be reassigned after acceptance');
  if (order.batchId && !input.batchId) throw new ApiError(409, 'Manage this assignment through its batch');
  if (order.deliveryAgentId === agentId) return order;
  if (order.deliveryAgentId && !String(input.reason || '').trim()) throw new ApiError(422, 'A reassignment reason is required');
  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : order.scheduledAt;
  if (scheduledAt && !Number.isFinite(+scheduledAt)) throw new ApiError(422, 'Invalid scheduled pickup');
  if (!scheduledAt && agent.status === 'OFFLINE') throw new ApiError(409, 'Agent is offline');
  const zone = input.zone || order.zone;
  if (agent.zones.length && (!zone || !agent.zones.includes(zone))) throw new ApiError(409, 'Select an authorized agent zone');
  if ((await ledgerTotals(tx, agentId)).outstandingCash >= settings.maxOutstandingCash) throw new ApiError(409, 'Agent cash limit reached');
  const workload = await tx.onlineOrder.aggregate({ where: { deliveryAgentId: agentId, status: { notIn: terminal } }, _sum: { packageCount: true } });
  if (Number(workload._sum.packageCount || 0) + order.packageCount > agent.capacity) throw new ApiError(409, 'Vehicle capacity exceeded');
  if (scheduledAt) {
    const shift = await tx.deliveryShift.findFirst({ where: { agentId, startsAt: { lte: scheduledAt }, endsAt: { gte: input.windowEnd ? new Date(input.windowEnd) : scheduledAt }, ...(zone ? { zone } : {}) } });
    if (!shift) throw new ApiError(409, 'Schedule a shift covering this delivery window first');
  }
  if (order.subscriptionReference && !order.subscriptionDeliveryReference) throw new ApiError(409, 'Unknown subscription delivery');
  const commission = agent.compensationPerDelivery ?? Number(order.deliveryFee) * 0.5;
  const updated = await tx.onlineOrder.update({ where: { id: orderId }, data: {
    deliveryAgentId: agentId, driverName: agent.name, driverPhone: agent.phone, driverPhotoUrl: agent.photoUrl, vehicleInfo: agent.vehicleInfo,
    status: 'DRIVER_ASSIGNED', kitchenReadyAt: order.kitchenReadyAt || (order.status === 'READY' ? new Date() : null),
    scheduledAt, zone, ...(input.windowEnd ? { windowEnd: new Date(input.windowEnd) } : {}),
    driverCommission: commission, assignmentDeadline: new Date((scheduledAt ? +scheduledAt : Date.now()) + settings.responseMinutes * 60000),
    deliveryPin: crypto.randomInt(0, 10000).toString().padStart(4, '0'), proofAttempts: 0,
    ...(input.batchId ? { batchId: input.batchId, stopPosition: input.stopPosition } : {})
  } });
  await createOrderTrackingEvent(tx, updated, updated.status, { metadata: { actorId, reason: input.reason || null } });
  await notifyAgent(tx, agentId, updated, 'New delivery assignment');
  if (order.deliveryAgentId) await notifyAgent(tx, order.deliveryAgentId, order, 'Delivery reassigned');
  await audit(tx, actorId, 'ASSIGNED', orderId, { agentId, reason: input.reason || null });
  return updated;
}
export async function transition(agentId, orderId, next, input = {}) {
  const result = await prisma.$transaction(async tx => {
    const { agent, order } = await ownedOrder(tx, orderId, agentId);
    if (order.status === next) return { order: await tx.onlineOrder.findUnique({ where: { id: orderId }, include: orderInclude }) };
    assertTransition(order.status, next);
    if (next === 'DRIVER_TO_RESTAURANT' && order.assignmentDeadline && order.assignmentDeadline < new Date()) throw new ApiError(409, 'Assignment expired; contact dispatch');
    if (next === 'PICKED_UP' && !order.kitchenReadyAt) throw new ApiError(409, 'Kitchen has not marked this order ready');
    if (next === 'OUT_FOR_DELIVERY' && order.batchId) {
      const uncollected = await tx.onlineOrder.count({ where: { batchId: order.batchId, status: { notIn: ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DRIVER_NEARBY', ...terminal] } } });
      if (uncollected) throw new ApiError(409, 'Collect every package before starting this batch');
    }
    if (next === 'DELIVERED') {
      const settings = await config(tx);
      if (order.subscriptionReference && !order.subscriptionDeliveryReference) throw new ApiError(409, 'Unknown subscription delivery');
      if (settings.requirePin && (!order.deliveryPin || order.proofAttempts >= 5 || String(input.pin || '') !== order.deliveryPin)) {
        await tx.onlineOrder.update({ where: { id: orderId }, data: { proofAttempts: { increment: 1 } } });
        return { proofError: true };
      }
      if (!['PREPAID', 'COD'].includes(order.paymentStatus)) throw new ApiError(409, 'Dispatch must confirm the payment arrangement');
      const collected = money(input.cashCollected ?? 0);
      if (collected !== Number(order.cashDue)) throw new ApiError(422, `Collect exactly ${order.cashDue} XAF or report a payment issue`);
      if (order.paymentStatus === 'PREPAID' && collected) throw new ApiError(422, 'Do not collect cash for prepaid deliveries');
      if (order.subscriptionDeliveryReference) await recordChopPassDelivery(tx, order);
      else await settleOrderLoyalty(tx, order, 'DELIVERED');
      await tx.deliveryLedger.create({ data: { reference: `earning:${orderId}`, agentId, orderId, type: 'EARNING', amount: order.driverCommission || 0, actorId: agent.userId } });
      if (collected) await tx.deliveryLedger.create({ data: { reference: `cash:${orderId}`, agentId, orderId, type: 'CASH_COLLECTION', amount: collected, actorId: agent.userId } });
      await notifyAgent(tx, agentId, order, 'Delivery compensation recorded');
    }
    const updated = await tx.onlineOrder.update({ where: { id: orderId }, data: {
      status: next, trackingUpdatedAt: new Date(),
      ...(next === 'DRIVER_TO_RESTAURANT' ? { driverAcceptedAt: new Date() } : {}),
      ...(next === 'DELIVERED' ? { driverDeliveredAt: new Date(), deliveredProof: { method: (await config(tx)).requirePin ? 'CUSTOMER_PIN' : 'MANUAL', actorId: agent.userId, at: new Date().toISOString(), cashCollected: Number(input.cashCollected || 0) } } : {})
    }, include: orderInclude });
    await createOrderTrackingEvent(tx, updated, next, { metadata: { actorId: agent.userId, agentId } });
    await audit(tx, agent.userId, next, orderId);
    return { order: updated };
  }, { timeout: 20000 });
  if (result.proofError) throw new ApiError(422, 'Invalid confirmation PIN or attempt limit reached; contact dispatch');
  return result.order;
}
export async function createBatch(input, actorId) {
  const { startsAt, endsAt } = dateRange(input.scheduledAt, input.windowEnd);
  const ids = [...new Set(input.orderIds || [])].sort();
  if (!ids.length || !input.zone || !input.pickupLocation) throw new ApiError(422, 'Orders, zone and pickup location are required');
  return prisma.$transaction(async tx => {
    const agent = await lockAgent(tx, input.agentId);
    const settings = await config(tx);
    if (ids.length > settings.maxBatchCapacity) throw new ApiError(422, 'Batch limit exceeded');
    const batch = await tx.deliveryBatch.create({ data: { reference: `BATCH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, agentId: agent.id, zone: input.zone, pickupLocation: input.pickupLocation, scheduledAt: startsAt, windowEnd: endsAt } });
    let packages = 0;
    for (const [position, id] of ids.entries()) {
      const order = await lockOrder(tx, id);
      if (order.batchId || order.deliveryAgentId) throw new ApiError(409, 'Batch orders must be unassigned');
      if (order.zone && order.zone !== input.zone) throw new ApiError(409, 'Batch zones must match');
      if (order.windowEnd && order.windowEnd < endsAt) throw new ApiError(409, 'Batch exceeds a customer delivery window');
      packages += order.packageCount;
      await assign(tx, id, agent.id, actorId, { ...input, batchId: batch.id, stopPosition: position });
    }
    if (packages > Math.min(settings.maxBatchCapacity, agent.capacity)) throw new ApiError(409, 'Package capacity exceeded');
    await audit(tx, actorId, 'BATCH_CREATED', batch.id, { orderIds: ids });
    return batch;
  }, { timeout: 20000 });
}
export { agentOrder };
