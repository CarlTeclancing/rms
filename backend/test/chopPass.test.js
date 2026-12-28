import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleFor } from '../src/services/chopPass.service.js';

const plan = { mealCount: 3, durationDays: 7, rules: { timeWindows: ['12:00-14:00'], deliveryDays: [1, 3, 5] } };
const monday = (() => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + ((8 - date.getUTCDay()) % 7) + 7);
  return date.toISOString().slice(0, 10);
})();

test('ChopPass schedules only permitted days and the purchased meal count', () => {
  const dates = scheduleFor(plan, { startDate: monday, deliveryDays: [1, 3, 5], timeWindow: '12:00-14:00' });
  assert.deepEqual(dates.map(date => date.getUTCDay()), [1, 3, 5]);
  assert.equal(dates.length, 3);
});

test('ChopPass rejects unavailable windows and schedules that cannot fit', () => {
  assert.throws(() => scheduleFor(plan, { startDate: monday, deliveryDays: [1], timeWindow: '18:00-20:00' }));
  assert.throws(() => scheduleFor(plan, { startDate: monday, deliveryDays: [1], timeWindow: '12:00-14:00' }));
});
