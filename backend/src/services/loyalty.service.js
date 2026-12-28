import { loyaltyMonth, loyaltyQuote, loyaltyRules } from '../../../shared/loyalty.js';
import { ApiError } from '../utils/apiError.js';

export async function getLoyaltyStatus(tx, customer, now = new Date()) {
  const period = loyaltyMonth(now);
  const month = await tx.customerLoyaltyMonth.findUnique({ where: { customerId_month: { customerId: customer.id, month: period.key } } });
  return { ...loyaltyRules, month: period.key, resetsAt: period.resetsAt, balance: customer.points, completedOrders: month?.completedOrders || 0, monthlyRewardAvailable: (month?.completedOrders || 0) >= loyaltyRules.monthlyTarget && !month?.rewardOrderId, monthlyRewardUsed: Boolean(month?.rewardOrderId) };
}

export async function reserveLoyalty(tx, customerId, orderId, input, now = new Date()) {
  // All spends and completion credits serialize on the account row.
  await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${customerId} FOR UPDATE`;
  const customer = await tx.customer.findUnique({ where: { id: customerId } });
  const points = input.pointsToRedeem ?? 0;
  if (!Number.isSafeInteger(points) || points < 0) throw new ApiError(422, 'Points must be a non-negative whole number');
  if (points > 0 && (customer.points < loyaltyRules.minimumRedemption || points > customer.points)) throw new ApiError(422, 'A balance of at least 1,000 points is required. Refresh your rewards balance.');
  const quote = loyaltyQuote({ ...input, points });
  if (quote.pointsRedeemed !== points) throw new ApiError(422, 'Points cannot exceed the remaining order total');
  let monthlyRewardMonth = null;
  if (input.useMonthlyReward) {
    monthlyRewardMonth = loyaltyMonth(now).key;
    const claimed = await tx.customerLoyaltyMonth.updateMany({ where: { customerId, month: monthlyRewardMonth, completedOrders: { gte: loyaltyRules.monthlyTarget }, rewardOrderId: null }, data: { rewardOrderId: orderId } });
    if (!claimed.count) throw new ApiError(409, 'Your monthly reward is not available. Refresh your rewards balance.');
  }
  if (points) await tx.customer.update({ where: { id: customerId }, data: { points: { decrement: points } } });
  return { ...quote, monthlyRewardMonth };
}

export async function settleOrderLoyalty(tx, order, status, now = new Date()) {
  if (!order.customerId) return;
  await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${order.customerId} FOR UPDATE`;
  if (status === 'DELIVERED' && !order.loyaltyCompletedAt) {
    const subscribed = await tx.chopPassSubscription.findFirst({ where: { customerId: order.customerId, status: 'ACTIVE', startsAt: { lte: now }, endsAt: { gt: now } }, select: { id: true } });
    const pointsAwarded = loyaltyRules.pointsPerOrder * (subscribed ? 2 : 1);
    await tx.onlineOrder.update({ where: { id: order.id }, data: { loyaltyCompletedAt: now, pointsAwarded } });
    await tx.customer.update({ where: { id: order.customerId }, data: { points: { increment: pointsAwarded } } });
    const month = loyaltyMonth(now).key;
    await tx.customerLoyaltyMonth.upsert({ where: { customerId_month: { customerId: order.customerId, month } }, create: { customerId: order.customerId, month, completedOrders: 1 }, update: { completedOrders: { increment: 1 } } });
  }
  if (status === 'CANCELLED' && order.status !== 'CANCELLED') {
    if (order.pointsRedeemed) await tx.customer.update({ where: { id: order.customerId }, data: { points: { increment: order.pointsRedeemed } } });
    if (order.monthlyRewardMonth) await tx.customerLoyaltyMonth.updateMany({ where: { customerId: order.customerId, month: order.monthlyRewardMonth, rewardOrderId: order.id }, data: { rewardOrderId: null } });
  }
}

export async function lockOrderForStatus(tx, id, status) {
  await tx.$queryRaw`SELECT id FROM "OnlineOrder" WHERE id = ${id} FOR UPDATE`;
  const order = await tx.onlineOrder.findUnique({ where: { id } });
  if (!order) throw new ApiError(404, 'Order not found');
  if (['DELIVERED', 'CANCELLED', 'FAILED', 'RETURNED'].includes(order.status) && status !== order.status) throw new ApiError(422, 'Closed orders cannot be reopened');
  return order;
}
