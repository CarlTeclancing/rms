import { ApiError } from '../utils/apiError.js';

export const CHOPPASS_TZ = 'Africa/Douala';
const dayMs = 86400000;
export const localDate = (value = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: CHOPPASS_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);

export function parseSlot(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new ApiError(422, 'Invalid delivery date');
  const midnight = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(+midnight) || midnight.toISOString().slice(0, 10) !== date) throw new ApiError(422, 'Invalid delivery date');
  const match = /^(\d{2}):(00|30)$/.exec(String(time));
  const hour = Number(match?.[1]);
  if (!match || hour < 10 || hour > 18) throw new ApiError(422, 'Delivery slots run from 10:00 to 19:00 in 30-minute intervals');
  const start = new Date(+midnight + (hour * 60 + Number(match[2]) - 60) * 60000);
  return { date, time, startsAt: start, endsAt: new Date(+start + 30 * 60000) };
}

export function allowedByPlan(plan, time) {
  const windows = plan.rules?.timeWindows;
  if (!Array.isArray(windows) || !windows.length) return true;
  const minutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return windows.some(window => {
    const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(window);
    if (!match) return false;
    return minutes >= Number(match[1]) * 60 + Number(match[2]) && minutes + 30 <= Number(match[3]) * 60 + Number(match[4]);
  });
}

export function buildSchedule(plan, input, now = new Date()) {
  const start = String(input.startDate || '');
  const startDate = new Date(`${start}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(+startDate) || startDate.toISOString().slice(0, 10) !== start || start < localDate(now) || +startDate > +now + 180 * dayMs) throw new ApiError(422, 'Invalid start date');
  const days = input.deliveryDays;
  if (!Array.isArray(days) || !days.length || days.some(n => !Number.isInteger(n) || n < 0 || n > 6) || new Set(days).size !== days.length) throw new ApiError(422, 'Choose valid delivery days');
  if (Array.isArray(plan.rules?.deliveryDays) && days.some(n => !plan.rules.deliveryDays.includes(n))) throw new ApiError(422, 'Delivery day is not supported by this plan');
  const overrides = input.selections || [];
  if (!Array.isArray(overrides) || overrides.length > plan.mealCount || overrides.some(row => !row || typeof row.date !== 'string') || new Set(overrides.map(row => `${row.date}@${row.baseTimeSlot || ''}`)).size !== overrides.length) throw new ApiError(422, 'Invalid date selections');
  const byDate = new Map(overrides.map(row => [`${row.date}@${row.baseTimeSlot || ''}`, row]));
  const defaultTime = input.timeSlot || String(input.timeWindow || '').slice(0, 5);
  const defaultTimes = input.timeSlots || plan.rules?.defaultTimeSlots || [defaultTime];
  const perDelivery = Number(plan.mealsPerDelivery || 1);
  if (!Number.isInteger(perDelivery) || perDelivery < 1 || perDelivery > plan.mealCount || !Array.isArray(defaultTimes) || !defaultTimes.length || new Set(defaultTimes).size !== defaultTimes.length) throw new ApiError(422, 'Invalid delivery configuration');
  const targetDeliveries = Math.ceil(plan.mealCount / perDelivery);
  const result = [];
  for (let offset = 0; offset < plan.durationDays && result.length < targetDeliveries; offset++) {
    const date = new Date(+startDate + offset * dayMs);
    if (!days.includes(date.getUTCDay())) continue;
    const key = date.toISOString().slice(0, 10);
    for (const baseTime of defaultTimes) {
      if (result.length >= targetDeliveries) break;
      const overrideKey = `${key}@${baseTime}`;
      const override = byDate.get(overrideKey) || byDate.get(`${key}@`) || {};
      const slot = parseSlot(key, override.timeSlot || baseTime);
      if (!allowedByPlan(plan, slot.time)) throw new ApiError(422, 'Delivery slot is outside this plan’s available windows');
      if (result.some(row => +row.startsAt === +slot.startsAt)) throw new ApiError(422, 'Choose distinct delivery times for the same date');
      const quantity = Math.min(perDelivery, plan.mealCount - result.reduce((sum, row) => sum + row.quantity, 0));
      const meals = override.meals || input.meals || [{ menuItemId: override.menuItemId || input.menuItemId, quantity }];
      if (!Array.isArray(meals) || !meals.length || meals.some(meal => !meal?.menuItemId || !Number.isInteger(meal.quantity) || meal.quantity < 1) || new Set(meals.map(meal => meal.menuItemId)).size !== meals.length || meals.reduce((sum, meal) => sum + meal.quantity, 0) !== quantity) throw new ApiError(422, 'Meal quantities must match the purchased allowance');
      result.push({ sequence: result.length + 1, ...slot, menuItemId: meals[0].menuItemId, meals, quantity, addressId: override.addressId || input.addressId || null, recipientName: override.recipientName || input.recipientName || null, recipientPhone: override.recipientPhone || input.recipientPhone || null });
      byDate.delete(overrideKey); byDate.delete(`${key}@`);
    }
  }
  if (result.length !== targetDeliveries || byDate.size) throw new ApiError(422, 'The selected dates cannot fit the plan');
  return result;
}

export function modificationAllowed(delivery, snapshot, now = new Date()) {
  if (delivery.status !== 'SCHEDULED' || delivery.fulfillmentOrderId) throw new ApiError(409, 'This delivery can no longer be edited');
  const hours = Number(snapshot.rules?.modificationDeadlineHours ?? 12);
  if (!Number.isInteger(hours) || hours < 0 || +new Date(delivery.scheduledAt) - +now < hours * 3600000) throw new ApiError(409, 'The modification deadline has passed');
}
