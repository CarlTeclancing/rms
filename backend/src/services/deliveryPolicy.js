import { ApiError } from '../utils/apiError.js';

export const deliveryDefaults = Object.freeze({ portalEnabled: true, newAssignments: true, activationHours: 24, responseMinutes: 30, maxBatchCapacity: 8, requirePin: true, trackingEnabled: true, locationSeconds: 30, maxOutstandingCash: 50000, automaticDispatch: false, subscriptionEnabled: false });
export const terminal = ['DELIVERED', 'CANCELLED', 'FAILED', 'RETURNED'];
export const transitions = Object.freeze({ DRIVER_ASSIGNED: ['DRIVER_TO_RESTAURANT'], DRIVER_TO_RESTAURANT: ['DRIVER_ARRIVED'], DRIVER_ARRIVED: ['PICKED_UP'], PICKED_UP: ['OUT_FOR_DELIVERY'], OUT_FOR_DELIVERY: ['DRIVER_NEARBY'], DRIVER_NEARBY: ['DELIVERED'] });
export function assertTransition(from, to) {
  if (from === to) return;
  if (!transitions[from]?.includes(to)) throw new ApiError(409, `Cannot change ${from} to ${to}`);
}
export function publicAgent(agent) {
  if (!agent) return null;
  const { id, code, name, phone, photoUrl, vehicleInfo, status } = agent;
  return { id, code, name, phone, photoUrl, vehicleInfo, status };
}
export function safeAgent(agent) {
  if (!agent) return null;
  const { activationHash, activationExpiresAt, activationAttempts, sessionVersion, user, ...safe } = agent;
  return safe;
}
export function agentOrder(order) {
  const { deliveryPin, proofAttempts, deliveredProof, notifications, customerEmail, ...safe } = order;
  return { ...safe, deliveryAgent: publicAgent(order.deliveryAgent) };
}
export function coordinate(value, minimum, maximum) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) throw new ApiError(422, 'Invalid location');
  return value;
}
export function money(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 99999999 || Math.abs(Math.round(amount * 100) - amount * 100) > 0.00001) throw new ApiError(422, 'Invalid amount');
  return amount;
}
export function dateRange(start, end) {
  const startsAt = new Date(start), endsAt = new Date(end);
  if (!Number.isFinite(+startsAt) || !Number.isFinite(+endsAt) || endsAt <= startsAt) throw new ApiError(422, 'A valid start and end time are required');
  return { startsAt, endsAt };
}
export function dayStart(now = new Date()) {
  const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return new Date(`${key}T00:00:00+01:00`);
}
