import { randomUUID } from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/apiError.js';

const day = 86400000;
const dateOnly = value => {
  const date = new Date(value);
  if (!Number.isFinite(+date) || !/^\d{4}-\d{2}-\d{2}$/.test(String(value)) || date.toISOString().slice(0, 10) !== value) throw new ApiError(422, 'Choose a valid start date');
  return date;
};

export function scheduleFor(plan, configuration) {
  const start = dateOnly(configuration.startDate);
  if (+start < Date.now() - day || +start > Date.now() + 180 * day) throw new ApiError(422, 'Start date is outside the allowed range');
  const days = configuration.deliveryDays;
  if (!Array.isArray(days) || !days.length || days.some(n => !Number.isInteger(n) || n < 0 || n > 6)) throw new ApiError(422, 'Choose delivery days');
  const allowed = plan.rules?.deliveryDays;
  if (Array.isArray(allowed) && days.some(n => !allowed.includes(n))) throw new ApiError(422, 'A delivery day is unavailable for this plan');
  const window = String(configuration.timeWindow || '');
  if (!window || !Array.isArray(plan.rules?.timeWindows) || !plan.rules.timeWindows.includes(window)) throw new ApiError(422, 'Choose an available delivery window');
  const results = [];
  for (let offset = 0; offset < plan.durationDays && results.length < plan.mealCount; offset++) {
    const date = new Date(+start + offset * day);
    if (days.includes(date.getUTCDay())) results.push(date);
  }
  if (results.length !== plan.mealCount) throw new ApiError(422, 'The schedule cannot fit all purchased meals');
  return results;
}

export async function createChopPassPurchase(req, res) {
  const input = req.body.chopPass;
  if (!input || typeof input !== 'object') throw new ApiError(422, 'Choose a ChopPass plan');
  const plan = await prisma.chopPassPlan.findUnique({ where: { id: input.planId }, include: { meals: { include: { menuItem: true } } } });
  if (!plan?.published || !plan.meals.length) throw new ApiError(422, 'This plan is unavailable');
  const customer = await prisma.customer.findUnique({ where: { id: req.customerSession.sub } });
  if (!customer) throw new ApiError(401, 'Sign in again');
  if (typeof input.address !== 'string' || !input.address.trim() || input.address.length > 500) throw new ApiError(422, 'Choose a delivery address');
  const meal = plan.meals.find(row => row.menuItemId === input.menuItemId && row.menuItem.isAvailable);
  if (!meal) throw new ApiError(422, 'Choose an available meal in this plan');
  const schedule = scheduleFor(plan, input);
  const requestId = String(req.body.requestId || '');
  if (requestId && !/^[a-zA-Z0-9-]{16,100}$/.test(requestId)) throw new ApiError(422, 'Invalid request identifier');
  const orderNo = requestId ? `WEB-CP-${requestId}` : `WEB-CP-${randomUUID()}`;
  const existing = await prisma.onlineOrder.findUnique({ where: { orderNo } });
  if (existing) {
    if (existing.customerId !== customer.id || existing.chopPassPlanId !== plan.id || existing.chopPassConfiguration?.startDate !== input.startDate || existing.chopPassConfiguration?.menuItemId !== input.menuItemId || existing.chopPassConfiguration?.address !== input.address.trim()) throw new ApiError(409, 'Request identifier already used');
    return res.status(200).json(existing);
  }
  const settings = await prisma.appSettings.findUnique({ where: { id: 'default' } });
  if (settings?.publicOrdering === false) throw new ApiError(403, 'Online ordering is unavailable');
  const fee = Number(settings?.deliveryFee ?? 1000) * plan.mealCount;
  const configuration = { startDate: input.startDate, deliveryDays: [...new Set(input.deliveryDays)], timeWindow: input.timeWindow, address: input.address.trim(), menuItemId: meal.menuItemId, schedule: schedule.map(d => d.toISOString()) };
  const order = await prisma.onlineOrder.create({ data: {
    orderNo, customerId: customer.id, customerName: customer.name, customerPhone: customer.phone,
    customerEmail: customer.email, deliveryAddress: configuration.address,
    status: 'PENDING', subtotal: plan.price, deliveryFee: fee, total: Number(plan.price) + fee,
    chopPassPlanId: plan.id, chopPassConfiguration: configuration, paymentStatus: 'UNCONFIRMED'
  } });
  return res.status(201).json(order);
}

export async function activateChopPass(tx, order) {
  if (!order.chopPassPlanId || order.status !== 'PENDING') return;
  const plan = await tx.chopPassPlan.findUnique({ where: { id: order.chopPassPlanId } });
  if (!plan) throw new ApiError(409, 'Plan no longer exists');
  const configuration = order.chopPassConfiguration;
  const schedule = configuration?.schedule;
  if (!Array.isArray(schedule) || schedule.length !== plan.mealCount) throw new ApiError(409, 'Invalid purchased schedule');
  const snapshot = { name: plan.name, price: Number(order.subtotal), mealCount: plan.mealCount, durationDays: plan.durationDays, version: plan.version, rules: plan.rules };
  const subscription = await tx.chopPassSubscription.create({ data: {
    purchaseOrderId: order.id, customerId: order.customerId, planId: plan.id,
    planSnapshot: snapshot, configuration, startsAt: new Date(schedule[0]),
    endsAt: new Date(schedule.at(-1)), allocated: plan.mealCount,
    deliveries: { create: schedule.map((scheduledAt, index) => ({ sequence: index + 1, scheduledAt: new Date(scheduledAt), menuItemId: configuration.menuItemId })) }
  } });
  await tx.notification.create({ data: { customerId: order.customerId, onlineOrderId: order.id, category: 'ORDERS', title: 'ChopPass active', body: `${plan.name} is ready. Your first meal is scheduled.`, deepLink: 'subscription:' + subscription.id, deliveredAt: new Date() } });
}

export async function recordChopPassDelivery(tx, order) {
  if (!order.subscriptionDeliveryReference) return;
  const delivery = await tx.chopPassDelivery.findUnique({ where: { id: order.subscriptionDeliveryReference } });
  if (!delivery || delivery.status === 'DELIVERED') return;
  await tx.$queryRaw`SELECT id FROM "ChopPassSubscription" WHERE id = ${delivery.subscriptionId} FOR UPDATE`;
  const subscription = await tx.chopPassSubscription.findUnique({ where: { id: delivery.subscriptionId } });
  if (subscription.delivered >= subscription.allocated) throw new ApiError(409, 'All meals have been fulfilled');
  await tx.chopPassDelivery.update({ where: { id: delivery.id }, data: { status: 'DELIVERED' } });
  await tx.chopPassSubscription.update({ where: { id: subscription.id }, data: { delivered: { increment: 1 }, ...(subscription.delivered + 1 === subscription.allocated ? { status: 'COMPLETED' } : {}) } });
}

export async function generateDueChopPassOrders(now = new Date()) {
  const due = await prisma.chopPassDelivery.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: new Date(+now + day) } }, select: { id: true }, take: 50, orderBy: { scheduledAt: 'asc' } });
  const created = [];
  for (const row of due) {
    const order = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "ChopPassDelivery" WHERE id = ${row.id} FOR UPDATE`;
      const delivery = await tx.chopPassDelivery.findUnique({ where: { id: row.id }, include: { subscription: { include: { purchaseOrder: true } } } });
      if (delivery?.status !== 'SCHEDULED' || delivery.fulfillmentOrderId || delivery.subscription.status !== 'ACTIVE') return null;
      const parent = delivery.subscription.purchaseOrder;
      const meal = await tx.menuItem.findUnique({ where: { id: delivery.menuItemId } });
      if (!meal?.isAvailable) return null;
      const fulfillment = await tx.onlineOrder.create({ data: {
        orderNo: `CP-${delivery.id}`, customerId: parent.customerId, customerName: parent.customerName,
        customerPhone: parent.customerPhone, customerEmail: parent.customerEmail,
        deliveryAddress: delivery.subscription.configuration.address,
        scheduledAt: delivery.scheduledAt, status: 'ACCEPTED',
        subscriptionReference: delivery.subscription.id, subscriptionPeriodReference: parent.id,
        subscriptionDeliveryReference: delivery.id, paymentStatus: 'PREPAID',
        subtotal: 0, deliveryFee: 0, total: 0, cashDue: 0,
        items: { create: [{ menuItemId: meal.id, quantity: 1, unitPrice: 0, total: 0 }] }
      } });
      await tx.chopPassDelivery.update({ where: { id: delivery.id }, data: { status: 'ORDERED', fulfillmentOrderId: fulfillment.id } });
      return fulfillment;
    });
    if (order) created.push(order);
  }
  return created;
}
