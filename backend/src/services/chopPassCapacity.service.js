import { ApiError } from '../utils/apiError.js';

export async function capacityForSlot(tx, plan, slot, zone, excludeDeliveryId = null, lock = false) {
  if (lock) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`choppass:${slot.startsAt.toISOString()}`}))`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`choppass:${slot.startsAt.toISOString()}:${zone}`}))`;
  }
  const existingRows = await tx.chopPassDelivery.findMany({ where: {
    ...(excludeDeliveryId ? { id: { not: excludeDeliveryId } } : {}),
    scheduledAt: { gte: slot.startsAt, lt: slot.endsAt },
    status: { in: ['HELD', 'SCHEDULED', 'ORDERED'] }
  }, include: { meals: { select: { quantity: true } } } });
  const existing = existingRows.reduce((sum, row) => sum + (row.meals.length ? row.meals.reduce((n, meal) => n + meal.quantity, 0) : 1), 0);
  const sameZone = await tx.chopPassDelivery.count({ where: {
    ...(excludeDeliveryId ? { id: { not: excludeDeliveryId } } : {}),
    scheduledAt: { gte: slot.startsAt, lt: slot.endsAt }, zone,
    status: { in: ['HELD', 'SCHEDULED', 'ORDERED'] }
  } });
  const shifts = await tx.deliveryShift.findMany({ where: { zone, startsAt: { lte: slot.startsAt }, endsAt: { gte: slot.endsAt }, agent: { accountStatus: 'ACTIVE' } }, include: { agent: { select: { capacity: true } } } });
  const staffing = shifts.reduce((sum, row) => sum + row.agent.capacity, 0);
  const kitchenLimit = Number(plan.rules?.kitchenCapacityPerSlot ?? 20);
  if (!Number.isInteger(kitchenLimit) || kitchenLimit < 1) throw new ApiError(422, 'Invalid kitchen capacity policy');
  const planDeliveryLimit = Number(plan.rules?.deliveryCapacityPerSlot ?? 8);
  if (!Number.isInteger(planDeliveryLimit) || planDeliveryLimit < 1) throw new ApiError(422, 'Invalid delivery capacity policy');
  const deliveryLimit = Math.min(planDeliveryLimit, staffing);
  return { kitchenRemaining: Math.max(0, kitchenLimit - existing), deliveryRemaining: Math.max(0, deliveryLimit - sameZone), kitchenLimit, deliveryLimit };
}

export async function requireSlotCapacity(tx, plan, slot, zone, excludeDeliveryId = null, quantity = 1) {
  const capacity = await capacityForSlot(tx, plan, slot, zone, excludeDeliveryId, true);
  if (capacity.kitchenRemaining < quantity || capacity.deliveryRemaining < 1) throw new ApiError(409, 'This delivery slot is full. Choose another 30-minute slot.');
  return capacity;
}
