import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { fcfa } from '../../../shared/orderExperience.js';
import { loyaltyMonth, loyaltyRules } from '../../../shared/loyalty.js';

export function RewardSavings({ pricing = {} }) {
  return <div className="space-y-2 text-sm text-green-700">
    {Number(pricing.mealDiscount) > 0 && <p className="flex justify-between gap-3"><span>Monthly meal reward</span><span>−{fcfa(pricing.mealDiscount)}</span></p>}
    {Number(pricing.deliveryDiscount) > 0 && <p className="flex justify-between gap-3"><span>Free delivery reward</span><span>−{fcfa(pricing.deliveryDiscount)}</span></p>}
    {Number(pricing.pointsRedeemed) > 0 && <p className="flex justify-between gap-3"><span>Points redeemed</span><span>−{fcfa(pricing.pointsRedeemed)}</span></p>}
  </div>;
}

export default function LoyaltyCard({ customer, usePoints, setUsePoints, useMonthlyReward, setUseMonthlyReward, pricing, disabled = false, collapsible = false }) {
  const loyalty = customer?.loyalty;
  const fresh = loyalty?.month === loyaltyMonth().key;
  const completed = fresh ? loyalty.completedOrders : 0;
  const available = fresh && loyalty.monthlyRewardAvailable;
  const balance = Number(customer?.points || 0);
  const [expanded, setExpanded] = useState(false);
  return <section className="my-4 rounded-2xl border border-orange-100 bg-orange-50 p-4 space-y-3">
    {collapsible ? (
      <button type="button" className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={expanded} aria-controls="profile-loyalty-details" onClick={() => setExpanded(value => !value)}>
        <span className="min-w-0">
          <span className="block text-lg font-semibold">Your rewards</span>
          <span className="mt-1 block text-sm text-stone-600">{completed} / {loyaltyRules.monthlyTarget} orders this month · {balance} points</span>
        </span>
        <ChevronDown size={20} className={`shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
    ) : <h2 className="text-lg font-semibold">Your rewards</h2>}
    {(!collapsible || expanded) && <div id={collapsible ? 'profile-loyalty-details' : undefined} className="space-y-3">
      <p className="text-sm">{completed} / {loyaltyRules.monthlyTarget} completed orders this month</p>
      <progress className="w-full accent-orange-500" value={Math.min(completed, loyaltyRules.monthlyTarget)} max={loyaltyRules.monthlyTarget} aria-label="Monthly order progress" />
      <p className="text-sm">{available ? 'Your 2,000 FCFA meal reward + free delivery is ready.' : fresh && loyalty.monthlyRewardUsed ? 'Monthly reward used or reserved on an order.' : 'Complete 10 orders to unlock up to 2,000 FCFA off your next order + free delivery.'}</p>
      <p className="text-xs text-stone-600">One reward per calendar month. Use it before month-end (Cameroon time). Pay any meal amount above 2,000 FCFA.</p>
      <p className="text-sm font-semibold">{balance} points = {fcfa(balance)}</p>
      <p className="text-xs text-stone-600">Earn 50 points per delivered order, or 100 with an active ChopPass. Redeem from a balance of 1,000 points against meals or delivery. Points carry over each month.</p>
      {setUsePoints && <>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(useMonthlyReward && available)} disabled={disabled || !available} onChange={event => setUseMonthlyReward(event.target.checked)} />Use monthly meal + delivery reward</label>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(usePoints && balance >= loyaltyRules.minimumRedemption)} disabled={disabled || balance < loyaltyRules.minimumRedemption} onChange={event => setUsePoints(event.target.checked)} />Use points ({pricing?.pointsRedeemed || 0} applied)</label>
        <RewardSavings pricing={pricing} />
      </>}
    </div>}
  </section>;
}
