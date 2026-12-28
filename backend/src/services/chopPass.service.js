import { randomUUID } from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/apiError.js';
import { isYaoundeLocation } from '../../../shared/cameroonLocations.js';
import { applyStockDeductions, buildSaleRowsAndDeductions } from './stock.service.js';

const day = 86400000;
const dateOnly = value => {
  const date = new Date(value);
  if (!Number.isFinite(+date) || !/^\d{4}-\d{2}-\d{2}$/.test(String(value)) || date.toISOString().slice(0, 10) !== value) throw new ApiError(422, 'Choose a valid start date');
  return date;
};

export function scheduleFor(plan, configuration) {
  const start = dateOnly(configuration.startDate);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  if (configuration.startDate < today || +start > Date.now() + 180 * day) throw new ApiError(422, 'Start date is outside the allowed range');
  const days = configuration.deliveryDays;
  if (!Array.isArray(days) || !days.length || days.some(n => !Number.isInteger(n) || n < 0 || n > 6)) throw new ApiError(422, 'Choose delivery days');
  const allowed = plan.rules?.deliveryDays;
  if (Array.isArray(allowed) && days.some(n => !allowed.includes(n))) throw new ApiError(422, 'A delivery day is unavailable for this plan');
  const window = String(configuration.timeWindow || '');
  if (!window || !Array.isArray(plan.rules?.timeWindows) || !plan.rules.timeWindows.includes(window)) throw new ApiError(422, 'Choose an available delivery window');
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(window);
  if (!match || +match[1] > 23 || +match[2] > 59 || +match[3] > 23 || +match[4] > 59 || (+match[3] * 60 + +match[4]) <= (+match[1] * 60 + +match[2])) throw new ApiError(422, 'Invalid delivery window');
  const results = [];
  for (let offset = 0; offset < plan.durationDays && results.length < plan.mealCount; offset++) {
    const date = new Date(+start + offset * day);
    if (days.includes(date.getUTCDay())) results.push(new Date(+date + ((+match[1] - 1) * 60 + +match[2]) * 60000));
  }
  if (results.length !== plan.mealCount) throw new ApiError(422, 'The schedule cannot fit all purchased meals');
  return results;
}

export async function createChopPassPurchase(req, res) {
  const input = req.body.chopPass;
  if (!input || typeof input !== 'object') throw new ApiError(422, 'Choose a ChopPass plan');
  const requestId = String(req.body.requestId || '');
  if (requestId && !/^[a-zA-Z0-9-]{16,100}$/.test(requestId)) throw new ApiError(422, 'Invalid request identifier');
  const orderNo = requestId ? `WEB-CP-${requestId}` : `WEB-CP-${randomUUID()}`;
  const existing = requestId ? await prisma.onlineOrder.findUnique({ where: { orderNo } }) : null;
  if (existing) {
    const saved = existing.chopPassConfiguration;
    if (existing.customerId !== req.customerSession.sub || existing.chopPassPlanId !== input.planId || saved?.startDate !== input.startDate || saved?.menuItemId !== input.menuItemId || saved?.address !== String(input.address || '').trim() || saved?.timeWindow !== input.timeWindow || !Array.isArray(input.deliveryDays) || JSON.stringify(saved?.deliveryDays?.slice().sort()) !== JSON.stringify(input.deliveryDays.slice().sort())) throw new ApiError(409, 'Request identifier already used');
    return res.status(200).json(existing);
  }
  const plan = await prisma.chopPassPlan.findUnique({ where: { id: input.planId }, include: { meals: { include: { menuItem: true } } } });
  if (!plan?.published || !plan.meals.length) throw new ApiError(422, 'This plan is unavailable');
  const customer = await prisma.customer.findUnique({ where: { id: req.customerSession.sub } });
  if (!customer) throw new ApiError(401, 'Sign in again');
  if (!isYaoundeLocation(customer.region, customer.city)) throw new ApiError(403, 'ChopPass is currently available only in Yaounde');
  if (typeof input.address !== 'string' || !input.address.trim() || input.address.length > 500) throw new ApiError(422, 'Choose a delivery address');
  const meal = plan.meals.find(row => row.menuItemId === input.menuItemId && row.menuItem.isAvailable);
  if (!meal) throw new ApiError(422, 'Choose an available meal in this plan');
  const schedule = scheduleFor(plan, input);
  const settings = await prisma.appSettings.findUnique({ where: { id: 'default' } });
  if (settings?.publicOrdering === false) throw new ApiError(403, 'Online ordering is unavailable');
  const fee = Number(settings?.deliveryFee ?? 1000) * plan.mealCount;
  const purchasedPlan = { name: plan.name, price: Number(plan.price), mealCount: plan.mealCount, durationDays: plan.durationDays, version: plan.version, rules: plan.rules };
  const configuration = { startDate: input.startDate, deliveryDays: [...new Set(input.deliveryDays)], timeWindow: input.timeWindow, address: input.address.trim(), menuItemId: meal.menuItemId, schedule: schedule.map(d => d.toISOString()), purchasedPlan };
  const order = await prisma.onlineOrder.create({ data: {
    orderNo, customerId: customer.id, customerName: customer.name, customerPhone: customer.phone,
    customerEmail: customer.email, deliveryAddress: configuration.address,
    status: 'PENDING', subtotal: plan.price, deliveryFee: fee, total: Number(plan.price) + fee,
    chopPassPlanId: plan.id, chopPassConfiguration: configuration, paymentStatus: 'UNCONFIRMED'
  } });
  try { await prisma.notification.create({ data: { customerId: customer.id, onlineOrderId: order.id, category: 'ORDERS', title: 'ChopPass order received', body: `${order.orderNo} is pending restaurant confirmation.`, deepLink: `order:${order.id}`, deliveredAt: new Date() } }); } catch { /* The order is already saved. */ }
  return res.status(201).json(order);
}

export async function activateChopPass(tx, order) {
  if (!order.chopPassPlanId || order.status !== 'PENDING') return;
  const plan = await tx.chopPassPlan.findUnique({ where: { id: order.chopPassPlanId } });
  if (!plan) throw new ApiError(409, 'Plan no longer exists');
  const configuration = order.chopPassConfiguration;
  const schedule = configuration?.schedule;
  if (!Array.isArray(schedule) || schedule.length !== configuration?.purchasedPlan?.mealCount) throw new ApiError(409, 'Invalid purchased schedule');
  const snapshot = configuration.purchasedPlan;
  if (!snapshot || snapshot.mealCount !== schedule.length || snapshot.price !== Number(order.subtotal)) throw new ApiError(409, 'Invalid purchased plan snapshot');
  const subscription = await tx.chopPassSubscription.create({ data: {
    purchaseOrderId: order.id, customerId: order.customerId, planId: plan.id,
    planSnapshot: snapshot, configuration, startsAt: new Date(schedule[0]),
    endsAt: new Date(schedule.at(-1)), allocated: snapshot.mealCount,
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
  const due = await prisma.chopPassDelivery.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: new Date(+now + day) } }, select: { id: true }, take: 500, orderBy: { scheduledAt: 'asc' } });
  const created = [];
  for (const row of due) {
    const order = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "ChopPassDelivery" WHERE id = ${row.id} FOR UPDATE`;
      const delivery = await tx.chopPassDelivery.findUnique({ where: { id: row.id }, include: { subscription: { include: { purchaseOrder: true } } } });
      if (delivery?.status !== 'SCHEDULED' || delivery.fulfillmentOrderId || delivery.subscription.status !== 'ACTIVE') return null;
      const parent = delivery.subscription.purchaseOrder;
      const meal = await tx.menuItem.findUnique({ where: { id: delivery.menuItemId } });
      if (!meal?.isAvailable) return null;
      const { deductions } = await buildSaleRowsAndDeductions(tx, [{ menuItemId: meal.id, quantity: 1 }]);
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
      await applyStockDeductions(tx, deductions, `ChopPass delivery ${delivery.id}`);
      await tx.chopPassDelivery.update({ where: { id: delivery.id }, data: { status: 'ORDERED', fulfillmentOrderId: fulfillment.id } });
      return fulfillment;
    });
    if (order) created.push(order);
  }
  return created;
}
