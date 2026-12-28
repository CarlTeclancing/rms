import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleFor } from '../src/services/chopPass.service.js';
import { parseSlot, modificationAllowed, buildSchedule } from '../src/services/chopPassSchedule.service.js';

const plan = { mealCount: 3, durationDays: 7, rules: { timeWindows: ['12:00-14:00'], deliveryDays: [1, 3, 5] } };
const monday = (() => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + ((8 - date.getUTCDay()) % 7) + 7);
  return date.toISOString().slice(0, 10);
})();

test('ChopPass schedules only permitted days and the purchased meal count', () => {
  const dates = scheduleFor(plan, { startDate: monday, deliveryDays: [1, 3, 5], timeWindow: '12:00-14:00', menuItemId: 'meal-a' });
  assert.deepEqual(dates.map(date => date.getUTCDay()), [1, 3, 5]);
  assert.equal(dates.length, 3);
});

test('ChopPass rejects unavailable windows and schedules that cannot fit', () => {
  assert.throws(() => scheduleFor(plan, { startDate: monday, deliveryDays: [1], timeWindow: '18:00-20:00', menuItemId: 'meal-a' }));
  assert.throws(() => scheduleFor(plan, { startDate: monday, deliveryDays: [1], timeWindow: '12:00-14:00', menuItemId: 'meal-a' }));
});

test('delivery slots use Douala time and end by 19:00', () => {
  assert.equal(parseSlot('2027-01-04', '10:00').startsAt.toISOString(), '2027-01-04T09:00:00.000Z');
  assert.equal(parseSlot('2027-01-04', '18:30').endsAt.toISOString(), '2027-01-04T18:00:00.000Z');
  for (const time of ['09:30', '19:00', '12:15', '25:00']) assert.throws(() => parseSlot('2027-01-04', time));
});

test('per-date choices preserve the purchased allowance and reject unknown dates', () => {
  const rows = buildSchedule(plan, { startDate: monday, deliveryDays: [1, 3, 5], timeSlot: '12:00', menuItemId: 'meal-a', selections: [{ date: monday, timeSlot: '12:30', menuItemId: 'meal-b' }] });
  assert.equal(rows.length, 3);
  assert.equal(rows[0].menuItemId, 'meal-b');
  assert.equal(rows[1].menuItemId, 'meal-a');
  assert.throws(() => buildSchedule(plan, { startDate: monday, deliveryDays: [1, 3, 5], timeSlot: '12:00', selections: [{ date: '2099-01-01' }] }));
});

test('editing rejects dispatched deliveries and expired deadlines', () => {
  const scheduledAt = new Date(Date.now() + 48 * 3600000);
  assert.doesNotThrow(() => modificationAllowed({ scheduledAt, status: 'SCHEDULED' }, { rules: { modificationDeadlineHours: 24 } }));
  assert.throws(() => modificationAllowed({ scheduledAt, status: 'ORDERED', fulfillmentOrderId: 'order' }, { rules: {} }));
  assert.throws(() => modificationAllowed({ scheduledAt: new Date(Date.now() + 2 * 3600000), status: 'SCHEDULED' }, { rules: { modificationDeadlineHours: 24 } }));
});

test('family allowance groups meals and full-day plan supports two slots per date', () => {
  const family = { mealCount: 20, mealsPerDelivery: 4, durationDays: 7, rules: { deliveryDays: [1, 2, 3, 4, 5, 6, 0], timeWindows: ['10:00-19:00'] } };
  const rows = buildSchedule(family, { startDate: monday, deliveryDays: [0, 1, 2, 3, 4, 5, 6], timeSlot: '12:00', menuItemId: 'meal-a' });
  assert.equal(rows.length, 5);
  assert.equal(rows.reduce((sum, row) => sum + row.quantity, 0), 20);
  assert.deepEqual(rows[0].meals, [{ menuItemId: 'meal-a', quantity: 4 }]);
  const fullDay = { mealCount: 6, mealsPerDelivery: 1, durationDays: 3, rules: { deliveryDays: [0, 1, 2, 3, 4, 5, 6], timeWindows: ['10:00-19:00'], defaultTimeSlots: ['12:00', '18:00'] } };
  const two = buildSchedule(fullDay, { startDate: monday, deliveryDays: [0, 1, 2, 3, 4, 5, 6], menuItemId: 'meal-a' });
  assert.equal(two.length, 6);
  assert.equal(two[0].date, two[1].date);
  assert.notEqual(two[0].time, two[1].time);
  assert.throws(() => buildSchedule(fullDay, { startDate: monday, deliveryDays: [0, 1, 2, 3, 4, 5, 6], menuItemId: 'meal-a', selections: [{ date: monday, baseTimeSlot: '18:00', timeSlot: '12:00' }] }));
});
