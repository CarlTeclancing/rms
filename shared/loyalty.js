export const loyaltyRules = Object.freeze({ pointsPerOrder: 50, minimumRedemption: 1000, monthlyTarget: 10, monthlyMealCredit: 2000 });

// Cameroon uses UTC+1 throughout the year. Reset at local midnight on the first.
export function loyaltyMonth(now = new Date()) {
  const local = new Date(new Date(now).getTime() + 3600000);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  return { key: `${year}-${String(month + 1).padStart(2, '0')}`, resetsAt: new Date(Date.UTC(year, month + 1, 1) - 3600000).toISOString() };
}

export function loyaltyQuote({ subtotal, deliveryFee, points = 0, useMonthlyReward = false }) {
  const mealDiscount = useMonthlyReward ? Math.min(Number(subtotal), loyaltyRules.monthlyMealCredit) : 0;
  const deliveryDiscount = useMonthlyReward ? Number(deliveryFee) : 0;
  const remaining = Math.max(0, Math.round((Number(subtotal) + Number(deliveryFee) - mealDiscount - deliveryDiscount) * 100) / 100);
  const pointsRedeemed = Math.min(Math.max(0, Math.floor(Number(points) || 0)), Math.floor(remaining));
  return { mealDiscount, deliveryDiscount, pointsRedeemed, total: Math.round((remaining - pointsRedeemed) * 100) / 100 };
}
