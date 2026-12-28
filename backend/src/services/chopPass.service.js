import { randomUUID, createHash } from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/apiError.js';
import { isYaoundeLocation } from '../../../shared/cameroonLocations.js';
import { applyStockDeductions, buildSaleRowsAndDeductions } from './stock.service.js';
import { isCameroonPhone } from '../../../shared/phone.js';
import { buildSchedule, parseSlot, allowedByPlan, modificationAllowed } from './chopPassSchedule.service.js';
import { requireSlotCapacity } from './chopPassCapacity.service.js';

const day = 86400000;
export function scheduleFor(plan, configuration) {
  return buildSchedule(plan, configuration).map(row => row.startsAt);
}

export async function editChopPassDelivery(customerId, subscriptionId, deliveryId, input) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "ChopPassSubscription" WHERE id = ${subscriptionId} FOR UPDATE`;
    const subscription = await tx.chopPassSubscription.findFirst({ where: { id: subscriptionId, customerId } });
    if (!subscription) throw new ApiError(404, 'Subscription not found');
    if (subscription.status !== 'ACTIVE' || subscription.endsAt < new Date()) throw new ApiError(409, 'Subscription is not active');
    await tx.$queryRaw`SELECT id FROM "ChopPassDelivery" WHERE id = ${deliveryId} FOR UPDATE`;
    const delivery = await tx.chopPassDelivery.findFirst({ where: { id: deliveryId, subscriptionId }, include: { meals: true } });
    if (!delivery) throw new ApiError(404, 'Delivery not found');
    modificationAllowed(delivery, subscription.planSnapshot);
    const date = input.date || new Date(delivery.scheduledAt.getTime() + 3600000).toISOString().slice(0, 10);
    const time = input.timeSlot || new Date(delivery.scheduledAt.getTime() + 3600000).toISOString().slice(11, 16);
    const slot = parseSlot(date, time);
    const rules = subscription.planSnapshot.rules || {};
    if (date !== new Date(+delivery.scheduledAt + 3600000).toISOString().slice(0, 10) && (rules.allowDayChange === false || rules.allowReschedule === false)) throw new ApiError(403, 'This plan does not allow date changes');
    if (time !== new Date(+delivery.scheduledAt + 3600000).toISOString().slice(11, 16) && rules.allowTimeChange === false) throw new ApiError(403, 'This plan does not allow time changes');
    if (input.addressId && input.addressId !== delivery.addressId && rules.allowAddressChange === false) throw new ApiError(403, 'This plan does not allow address changes');
    const firstDate = new Date(`${subscription.configuration.startDate}T00:00:00Z`);
    const lastDate = new Date(+firstDate + (subscription.planSnapshot.durationDays - 1) * day).toISOString().slice(0, 10);
    if (date < subscription.configuration.startDate || date > lastDate) throw new ApiError(422, 'Delivery date is outside the purchased plan');
    if (Array.isArray(subscription.planSnapshot.rules?.deliveryDays) && !subscription.planSnapshot.rules.deliveryDays.includes(new Date(`${date}T00:00:00Z`).getUTCDay())) throw new ApiError(422, 'Delivery day is outside the purchased plan');
    const deadlineHours = Number(subscription.planSnapshot.rules?.modificationDeadlineHours ?? 12);
    if (+slot.startsAt - Date.now() < deadlineHours * 3600000) throw new ApiError(409, 'The new slot is past the modification deadline');
    if (await tx.chopPassDelivery.count({ where: { subscriptionId, id: { not: delivery.id }, scheduledAt: slot.startsAt, status: { in: ['HELD', 'SCHEDULED', 'ORDERED'] } } })) throw new ApiError(409, 'A meal is already scheduled for this slot');
    if (!allowedByPlan(subscription.planSnapshot, time)) throw new ApiError(422, 'Slot is outside the purchased plan windows');
    const selectedMeals = input.meals || (input.menuItemId ? [{ menuItemId: input.menuItemId, quantity: delivery.meals.reduce((sum, meal) => sum + meal.quantity, 0) || 1 }] : null);
    if (selectedMeals) {
      if (rules.allowMealChange === false) throw new ApiError(403, 'This plan does not allow meal changes');
      const previousQuantity = delivery.meals.reduce((sum, meal) => sum + meal.quantity, 0) || 1;
      if (!Array.isArray(selectedMeals) || !selectedMeals.length || selectedMeals.some(meal => !Number.isInteger(meal.quantity) || meal.quantity < 1 || !subscription.planSnapshot.eligibleMealIds?.includes(meal.menuItemId)) || new Set(selectedMeals.map(meal => meal.menuItemId)).size !== selectedMeals.length || selectedMeals.reduce((sum, meal) => sum + meal.quantity, 0) !== previousQuantity) throw new ApiError(422, 'Meal changes must preserve the purchased allowance');
      const available = await tx.menuItem.count({ where: { id: { in: selectedMeals.map(meal => meal.menuItemId) }, isAvailable: true } });
      if (available !== selectedMeals.length) throw new ApiError(422, 'A selected meal is unavailable');
    }
    const address = input.addressId ? await tx.customerAddress.findFirst({ where: { id: input.addressId, customerId } }) : await tx.customerAddress.findFirst({ where: { id: delivery.addressId || '', customerId } });
    if (!address) throw new ApiError(422, 'Choose an owned delivery address');
    if (Array.isArray(subscription.planSnapshot.rules?.zones) && subscription.planSnapshot.rules.zones.length && !subscription.planSnapshot.rules.zones.includes(address.zone)) throw new ApiError(422, 'Address is outside the delivery zone');
    if (input.recipientPhone && !isCameroonPhone(input.recipientPhone)) throw new ApiError(422, 'Invalid recipient phone');
    const plan = { rules: subscription.planSnapshot.rules };
    if (+slot.startsAt !== +delivery.scheduledAt || address.zone !== delivery.zone) await requireSlotCapacity(tx, plan, slot, address.zone, delivery.id, delivery.meals.reduce((sum, meal) => sum + meal.quantity, 0) || 1);
    const before = { scheduledAt: delivery.scheduledAt, meals: delivery.meals.map(meal => ({ menuItemId: meal.menuItemId, quantity: meal.quantity })), addressId: delivery.addressId, recipientName: delivery.recipientName, recipientPhone: delivery.recipientPhone };
    const updated = await tx.chopPassDelivery.update({ where: { id: delivery.id }, data: { scheduledAt: slot.startsAt, windowEnd: slot.endsAt, menuItemId: selectedMeals?.[0].menuItemId || delivery.menuItemId, addressId: address.id, addressSnapshot: address.line, zone: address.zone, recipientName: input.recipientName === undefined ? delivery.recipientName : String(input.recipientName).slice(0, 100), recipientPhone: input.recipientPhone === undefined ? delivery.recipientPhone : input.recipientPhone } });
    if (selectedMeals) {
      await tx.chopPassDeliveryMeal.deleteMany({ where: { deliveryId: delivery.id } });
      await tx.chopPassDeliveryMeal.createMany({ data: selectedMeals.map(meal => ({ deliveryId: delivery.id, subscriptionId, menuItemId: meal.menuItemId, quantity: meal.quantity, specialInstructions: meal.specialInstructions || null })) });
    }
    await tx.chopPassActivity.create({ data: { subscriptionId, actorCustomerId: customerId, action: 'DELIVERY_EDITED', before, after: { deliveryId, scheduledAt: updated.scheduledAt, meals: selectedMeals || delivery.meals.map(meal => ({ menuItemId: meal.menuItemId, quantity: meal.quantity })), addressId: updated.addressId } } });
    return updated;
  }, { timeout: 20000 });
}

export async function applyRecurringChopPassPreferences(customerId, subscriptionId, input) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "ChopPassSubscription" WHERE id = ${subscriptionId} FOR UPDATE`;
    const subscription = await tx.chopPassSubscription.findFirst({ where: { id: subscriptionId, customerId } });
    if (!subscription) throw new ApiError(404, 'Subscription not found');
    if (subscription.status !== 'ACTIVE' || subscription.endsAt < new Date()) throw new ApiError(409, 'Subscription is not active');
    const snapshot = subscription.planSnapshot;
    if (input.menuItemId && snapshot.rules?.allowMealChange === false) throw new ApiError(403, 'This plan does not allow meal changes');
    if (input.timeSlot && snapshot.rules?.allowTimeChange === false) throw new ApiError(403, 'This plan does not allow time changes');
    if (input.addressId && snapshot.rules?.allowAddressChange === false) throw new ApiError(403, 'This plan does not allow address changes');
    const meal = input.menuItemId ? await tx.menuItem.findUnique({ where: { id: input.menuItemId } }) : null;
    if (input.menuItemId && (!snapshot.eligibleMealIds?.includes(input.menuItemId) || !meal?.isAvailable)) throw new ApiError(422, 'Meal is unavailable or ineligible');
    if (input.recipientPhone && !isCameroonPhone(input.recipientPhone)) throw new ApiError(422, 'Invalid recipient phone');
    const address = input.addressId ? await tx.customerAddress.findFirst({ where: { id: input.addressId, customerId } }) : null;
    if (input.addressId && !address) throw new ApiError(404, 'Address not found');
    if (address && Array.isArray(snapshot.rules?.zones) && snapshot.rules.zones.length && !snapshot.rules.zones.includes(address.zone)) throw new ApiError(422, 'Address is outside the delivery zone');
    const cutoff = new Date(input.fromDate || Date.now());
    if (!Number.isFinite(+cutoff)) throw new ApiError(422, 'Invalid start date');
    const deliveries = await tx.chopPassDelivery.findMany({ where: { subscriptionId, status: 'SCHEDULED', fulfillmentOrderId: null, scheduledAt: { gte: cutoff } }, orderBy: { scheduledAt: 'asc' } });
    if (input.timeSlot) {
      parseSlot(new Date(Date.now() + 86400000).toISOString().slice(0, 10), input.timeSlot);
      await tx.chopPassDeliveryPreference.deleteMany({ where: { subscriptionId } });
      await tx.chopPassDeliveryPreference.createMany({ data: [...new Set(subscription.configuration.deliveryDays || [])].map(dayOfWeek => ({ subscriptionId, dayOfWeek, deliveryTime: input.timeSlot })) });
    }
    const updated = [];
    for (const delivery of deliveries) {
      await tx.$queryRaw`SELECT id FROM "ChopPassDelivery" WHERE id = ${delivery.id} FOR UPDATE`;
      const current = await tx.chopPassDelivery.findUnique({ where: { id: delivery.id }, include: { meals: true } });
      try { modificationAllowed(current, snapshot); } catch { continue; }
      const date = new Date(+delivery.scheduledAt + 3600000).toISOString().slice(0, 10);
      const time = input.timeSlot || new Date(+delivery.scheduledAt + 3600000).toISOString().slice(11, 16);
      const slot = parseSlot(date, time);
      if (!allowedByPlan(snapshot, time)) throw new ApiError(422, 'Slot is outside the purchased plan windows');
      if (+slot.startsAt - Date.now() < Number(snapshot.rules?.modificationDeadlineHours ?? 12) * 3600000) continue;
      const zone = address?.zone || delivery.zone;
      if (+slot.startsAt !== +delivery.scheduledAt || zone !== delivery.zone) await requireSlotCapacity(tx, { rules: snapshot.rules }, slot, zone, delivery.id, current.meals?.reduce((sum, meal) => sum + meal.quantity, 0) || 1);
      const before = { scheduledAt: delivery.scheduledAt, menuItemId: delivery.menuItemId, addressId: delivery.addressId };
      const row = await tx.chopPassDelivery.update({ where: { id: delivery.id }, data: { scheduledAt: slot.startsAt, windowEnd: slot.endsAt, ...(input.menuItemId ? { menuItemId: input.menuItemId } : {}), ...(address ? { addressId: address.id, addressSnapshot: address.line, zone } : {}), ...(input.recipientName !== undefined ? { recipientName: String(input.recipientName).slice(0, 100) } : {}), ...(input.recipientPhone !== undefined ? { recipientPhone: input.recipientPhone } : {}) } });
      if (input.menuItemId) {
        const quantity = current.meals.reduce((sum, meal) => sum + meal.quantity, 0) || 1;
        await tx.chopPassDeliveryMeal.deleteMany({ where: { deliveryId: delivery.id } });
        await tx.chopPassDeliveryMeal.create({ data: { deliveryId: delivery.id, subscriptionId, menuItemId: input.menuItemId, quantity } });
      }
      await tx.chopPassActivity.create({ data: { subscriptionId, actorCustomerId: customerId, action: 'RECURRING_PREFERENCE_APPLIED', before, after: { deliveryId: row.id, scheduledAt: row.scheduledAt, menuItemId: row.menuItemId } } });
      updated.push(row);
    }
    return updated;
  }, { timeout: 30000 });
}

async function addressFor(tx, customer, input, fallback = null) {
  if (input.addressId) {
    const address = await tx.customerAddress.findFirst({ where: { id: input.addressId, customerId: customer.id } });
    if (!address) throw new ApiError(404, 'Delivery address not found');
    return address;
  }
  if (fallback) return fallback;
  const line = String(input.address || customer.address || '').trim();
  const zone = String(input.zone || customer.city || '').trim();
  if (!line || line.length > 500 || !zone || zone.length > 100) throw new ApiError(422, 'Choose a delivery address and zone');
  return tx.customerAddress.create({ data: { customerId: customer.id, label: 'ChopPass', line, zone } });
}

export async function createChopPassPurchase(req, res) {
  const input = req.body.chopPass;
  if (!input || typeof input !== 'object') throw new ApiError(422, 'Choose a ChopPass plan');
  const requestId = String(req.body.requestId || '');
  if (requestId && !/^[a-zA-Z0-9-]{16,100}$/.test(requestId)) throw new ApiError(422, 'Invalid request identifier');
  const orderNo = requestId ? `WEB-CP-${requestId}` : `WEB-CP-${randomUUID()}`;
  const requestFingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const existing = requestId ? await prisma.onlineOrder.findUnique({ where: { orderNo } }) : null;
  if (existing) {
    const saved = existing.chopPassConfiguration;
    if (existing.customerId !== req.customerSession.sub || saved?.requestFingerprint !== requestFingerprint) throw new ApiError(409, 'Request identifier already used');
    return res.status(200).json(existing);
  }
  const plan = await prisma.chopPassPlan.findUnique({ where: { id: input.planId }, include: { meals: { where: { isActive: true }, include: { menuItem: true } } } });
  if (!plan?.published || plan.state !== 'PUBLISHED' || !plan.meals.length) throw new ApiError(422, 'This plan is unavailable');
  const customer = await prisma.customer.findUnique({ where: { id: req.customerSession.sub } });
  if (!customer) throw new ApiError(401, 'Sign in again');
  if (!isYaoundeLocation(customer.region, customer.city)) throw new ApiError(403, 'ChopPass is currently available only in Yaounde');
  const schedule = buildSchedule(plan, input);
  for (const row of schedule) {
    if (row.meals.some(selected => !plan.meals.some(meal => meal.menuItemId === selected.menuItemId && meal.menuItem.isAvailable))) throw new ApiError(422, 'Select available eligible meals for every date');
    if (row.recipientPhone && !isCameroonPhone(row.recipientPhone)) throw new ApiError(422, 'Invalid recipient phone');
  }
  const settings = await prisma.appSettings.findUnique({ where: { id: 'default' } });
  if (settings?.publicOrdering === false) throw new ApiError(403, 'Online ordering is unavailable');
  const fee = plan.deliveryFeeIncluded ? 0 : Number(settings?.deliveryFee ?? 1000) * schedule.length;
  const purchasedPlan = { name: plan.name, price: Number(plan.price), mealCount: plan.mealCount, mealsPerDelivery: plan.mealsPerDelivery, beneficiaries: plan.beneficiaries, durationDays: plan.durationDays, durationValue: plan.durationValue, durationUnit: plan.durationUnit, version: plan.version, rules: plan.rules, eligibleMealIds: plan.meals.map(row => row.menuItemId), eligibleMeals: plan.meals.map(row => ({ id: row.menuItemId, name: row.menuItem.name })) };
  let order;
  try { order = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`choppass:plan:${plan.id}`}))`;
    const currentPlan = await tx.chopPassPlan.findUnique({ where: { id: plan.id } });
    if (currentPlan?.state !== 'PUBLISHED' || !currentPlan.published) throw new ApiError(409, 'This plan is no longer available');
    if (plan.maxSubscribers && await tx.chopPassSubscription.count({ where: { planId: plan.id, status: { in: ['PENDING','ACTIVE'] } } }) >= plan.maxSubscribers) throw new ApiError(409, 'This plan has reached its subscriber limit');
    const defaultAddress = await addressFor(tx, customer, input);
    const prepared = [];
    for (const row of schedule) {
      const address = await addressFor(tx, customer, row, defaultAddress);
      if (Array.isArray(plan.rules?.zones) && plan.rules.zones.length && !plan.rules.zones.includes(address.zone)) throw new ApiError(422, 'Address is outside this plan’s delivery zones');
      await requireSlotCapacity(tx, plan, row, address.zone, null, row.quantity);
      prepared.push({ ...row, addressId: address.id, addressSnapshot: address.line, zone: address.zone });
    }
    const configuration = { requestFingerprint, startDate: input.startDate, deliveryDays: input.deliveryDays, submittedSelections: input.selections || [], purchasedPlan, schedule: prepared.map(row => ({ date: row.date, timeSlot: row.time, meals: row.meals, menuItemId: row.menuItemId, addressId: row.addressId, addressSnapshot: row.addressSnapshot, zone: row.zone, recipientName: row.recipientName, recipientPhone: row.recipientPhone, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString() })) };
    const created = await tx.onlineOrder.create({ data: {
      orderNo, customerId: customer.id, customerName: customer.name, customerPhone: customer.phone,
      customerEmail: customer.email, deliveryAddress: defaultAddress.line, deliveryAddressId: defaultAddress.id,
      status: 'PENDING', subtotal: plan.price, deliveryFee: fee, total: Number(plan.price) + fee,
      chopPassPlanId: plan.id, chopPassConfiguration: configuration, paymentStatus: 'UNCONFIRMED'
    } });
    await tx.deliveryTrackingEvent.create({ data: { onlineOrderId: created.id, status: 'PENDING', title: 'ChopPass order received', metadata: { requestFingerprint } } });
    const subscription = await tx.chopPassSubscription.create({ data: {
      purchaseOrderId: created.id, customerId: customer.id, planId: plan.id,
      planSnapshot: purchasedPlan, configuration, status: 'PENDING', startsAt: new Date(+new Date(`${input.startDate}T00:00:00Z`) - 3600000),
      endsAt: parseSlot(new Date(+new Date(`${input.startDate}T00:00:00Z`) + (plan.durationDays - 1) * day).toISOString().slice(0, 10), '18:30').endsAt, allocated: plan.mealCount,
      eligibleMeals: { create: plan.meals.map(row => ({ menuItemId: row.menuItemId, productName: row.menuItem.name })) }
    } });
    for (const row of prepared) {
      const delivery = await tx.chopPassDelivery.create({ data: {
      subscriptionId: subscription.id, sequence: row.sequence, scheduledAt: row.startsAt, windowEnd: row.endsAt,
      menuItemId: row.menuItemId, addressId: row.addressId, addressSnapshot: row.addressSnapshot,
      zone: row.zone, recipientName: row.recipientName, recipientPhone: row.recipientPhone, status: 'HELD'
    } });
      await tx.chopPassDeliveryMeal.createMany({ data: row.meals.map(meal => ({ deliveryId: delivery.id, subscriptionId: subscription.id, menuItemId: meal.menuItemId, quantity: meal.quantity, specialInstructions: meal.specialInstructions || null })) });
    }
    await tx.chopPassActivity.create({ data: { subscriptionId: subscription.id, actorCustomerId: customer.id, action: 'PURCHASE_CREATED', after: { purchaseOrderId: created.id, allocated: plan.mealCount } } });
    return created;
  }, { timeout: 20000 }); } catch (error) {
    if (requestId && error.code === 'P2002') {
      const replay = await prisma.onlineOrder.findUnique({ where: { orderNo } });
      if (replay?.customerId === customer.id && replay.chopPassConfiguration?.requestFingerprint === requestFingerprint) return res.status(200).json(replay);
    }
    throw error;
  }
  try { await prisma.notification.create({ data: { customerId: customer.id, onlineOrderId: order.id, category: 'ORDERS', title: 'ChopPass order received', body: `${order.orderNo} is pending restaurant confirmation.`, deepLink: `order:${order.id}`, deliveredAt: new Date() } }); } catch { /* The order is already saved. */ }
  return res.status(201).json(order);
}

export async function activateChopPass(tx, order) {
  if (!order.chopPassPlanId || order.status !== 'PENDING') return;
  const plan = await tx.chopPassPlan.findUnique({ where: { id: order.chopPassPlanId } });
  if (!plan) throw new ApiError(409, 'Plan no longer exists');
  const configuration = order.chopPassConfiguration;
  const schedule = configuration?.schedule;
  if (!Array.isArray(schedule) || !schedule.length) throw new ApiError(409, 'Invalid purchased schedule');
  const snapshot = configuration.purchasedPlan;
  const scheduledQuantity = schedule.reduce((sum, row) => sum + (Array.isArray(row?.meals) ? row.meals.reduce((n, meal) => n + meal.quantity, 0) : 1), 0);
  if (!snapshot || snapshot.mealCount !== scheduledQuantity || snapshot.price !== Number(order.subtotal)) throw new ApiError(409, 'Invalid purchased plan snapshot');
  let subscription = await tx.chopPassSubscription.findUnique({ where: { purchaseOrderId: order.id } });
  if (subscription?.status === 'ACTIVE') return;
  if (subscription) {
    if (subscription.status !== 'PENDING') throw new ApiError(409, 'Subscription cannot be activated');
    subscription = await tx.chopPassSubscription.update({ where: { id: subscription.id }, data: { status: 'ACTIVE' } });
    await tx.chopPassDelivery.updateMany({ where: { subscriptionId: subscription.id, status: 'HELD' }, data: { status: 'SCHEDULED' } });
  } else {
    subscription = await tx.chopPassSubscription.create({ data: {
      purchaseOrderId: order.id, customerId: order.customerId, planId: plan.id,
      planSnapshot: snapshot, configuration, startsAt: new Date(schedule[0]),
      endsAt: new Date(schedule.at(-1)), allocated: snapshot.mealCount,
      deliveries: { create: schedule.map((scheduledAt, index) => ({ sequence: index + 1, scheduledAt: new Date(scheduledAt), menuItemId: configuration.menuItemId })) }
    } });
  }
  await tx.chopPassActivity.create({ data: { subscriptionId: subscription.id, action: 'ACTIVATED', after: { orderId: order.id } } });
  await tx.notification.create({ data: { customerId: order.customerId, onlineOrderId: order.id, category: 'ORDERS', title: 'ChopPass active', body: `${plan.name} is ready. Your first meal is scheduled.`, deepLink: 'subscription:' + subscription.id, deliveredAt: new Date() } });
}

export async function cancelPendingChopPass(tx, order) {
  if (!order.chopPassPlanId || order.status !== 'PENDING') return;
  const subscription = await tx.chopPassSubscription.findUnique({ where: { purchaseOrderId: order.id } });
  if (!subscription || subscription.status !== 'PENDING') return;
  await tx.chopPassSubscription.update({ where: { id: subscription.id }, data: { status: 'CANCELLED' } });
  await tx.chopPassDelivery.updateMany({ where: { subscriptionId: subscription.id, status: 'HELD' }, data: { status: 'CANCELLED' } });
  await tx.chopPassActivity.create({ data: { subscriptionId: subscription.id, action: 'PURCHASE_CANCELLED', before: { status: 'PENDING' } } });
}

export async function recordChopPassDelivery(tx, order) {
  if (!order.subscriptionDeliveryReference) return;
  const delivery = await tx.chopPassDelivery.findUnique({ where: { id: order.subscriptionDeliveryReference } });
  if (!delivery || delivery.status === 'DELIVERED') return;
  await tx.$queryRaw`SELECT id FROM "ChopPassSubscription" WHERE id = ${delivery.subscriptionId} FOR UPDATE`;
  const current = await tx.chopPassDelivery.findUnique({ where: { id: delivery.id }, include: { meals: true } });
  if (current.status === 'DELIVERED') return;
  const subscription = await tx.chopPassSubscription.findUnique({ where: { id: delivery.subscriptionId } });
  const quantity = current.meals.length ? current.meals.reduce((sum, meal) => sum + meal.quantity, 0) : 1;
  if (subscription.delivered + quantity > subscription.allocated) throw new ApiError(409, 'All meals have been fulfilled');
  await tx.chopPassDelivery.update({ where: { id: delivery.id }, data: { status: 'DELIVERED' } });
  await tx.chopPassSubscription.update({ where: { id: subscription.id }, data: { delivered: { increment: quantity }, ...(subscription.delivered + quantity === subscription.allocated ? { status: 'COMPLETED' } : {}) } });
  await tx.chopPassActivity.create({ data: { subscriptionId: subscription.id, action: 'DELIVERED', after: { deliveryId: delivery.id, orderId: order.id } } });
}

export async function generateDueChopPassOrders(now = new Date()) {
  const due = await prisma.chopPassDelivery.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: new Date(+now + day) } }, select: { id: true }, take: 500, orderBy: { scheduledAt: 'asc' } });
  const created = [];
  for (const row of due) {
    const order = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "ChopPassDelivery" WHERE id = ${row.id} FOR UPDATE`;
      const delivery = await tx.chopPassDelivery.findUnique({ where: { id: row.id }, include: { meals: true, subscription: { include: { purchaseOrder: true } } } });
      if (delivery?.status !== 'SCHEDULED' || delivery.fulfillmentOrderId || delivery.subscription.status !== 'ACTIVE') return null;
      const parent = delivery.subscription.purchaseOrder;
      const selections = delivery.meals.length ? delivery.meals.map(meal => ({ menuItemId: meal.menuItemId, quantity: meal.quantity })) : [{ menuItemId: delivery.menuItemId, quantity: 1 }];
      const meals = await tx.menuItem.findMany({ where: { id: { in: selections.map(meal => meal.menuItemId) }, isAvailable: true } });
      if (meals.length !== selections.length) return null;
      const { deductions } = await buildSaleRowsAndDeductions(tx, selections);
      const fulfillment = await tx.onlineOrder.create({ data: {
        orderNo: `CP-${delivery.id}`, customerId: parent.customerId, customerName: parent.customerName,
        customerPhone: parent.customerPhone, customerEmail: parent.customerEmail,
        deliveryAddress: delivery.addressSnapshot || delivery.subscription.configuration.address,
        deliveryAddressId: delivery.addressId, recipientName: delivery.recipientName, recipientPhone: delivery.recipientPhone,
        zone: delivery.zone, scheduledAt: delivery.scheduledAt, windowEnd: delivery.windowEnd, status: 'ACCEPTED',
        subscriptionReference: delivery.subscription.id, subscriptionPeriodReference: parent.id,
        subscriptionDeliveryReference: delivery.id, paymentStatus: 'PREPAID',
        subtotal: 0, deliveryFee: 0, total: 0, cashDue: 0,
        items: { create: selections.map(meal => ({ menuItemId: meal.menuItemId, quantity: meal.quantity, unitPrice: 0, total: 0 })) }
      } });
      await tx.deliveryTrackingEvent.create({ data: { onlineOrderId: fulfillment.id, status: 'ACCEPTED', title: 'ChopPass meal scheduled', metadata: { subscriptionId: delivery.subscriptionId, deliveryId: delivery.id } } });
      await applyStockDeductions(tx, deductions, `ChopPass delivery ${delivery.id}`);
      await tx.chopPassDelivery.update({ where: { id: delivery.id }, data: { status: 'ORDERED', fulfillmentOrderId: fulfillment.id } });
      await tx.chopPassActivity.create({ data: { subscriptionId: delivery.subscriptionId, action: 'FULFILLMENT_ORDER_CREATED', after: { deliveryId: delivery.id, orderId: fulfillment.id } } });
      return fulfillment;
    });
    if (order) created.push(order);
  }
  return created;
}
