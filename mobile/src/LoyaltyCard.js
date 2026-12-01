import { View, Switch, StyleSheet } from 'react-native';
import { Text } from './Typography';
import { fcfa } from '../../shared/orderExperience';
import { loyaltyMonth, loyaltyRules } from '../../shared/loyalty';
import tokens from '../../shared/designTokens.json';

export function RewardSavings({ pricing = {} }) {
  return <View style={{ gap: 6 }}>{[['Monthly meal reward', pricing.mealDiscount], ['Free delivery reward', pricing.deliveryDiscount], ['Points redeemed', pricing.pointsRedeemed]].filter(([, amount]) => Number(amount) > 0).map(([label, amount]) => <View key={label} style={s.row}><Text style={s.saving}>{label}</Text><Text style={s.saving}>−{fcfa(amount)}</Text></View>)}</View>;
}

export default function LoyaltyCard({ customer, usePoints, setUsePoints, useMonthlyReward, setUseMonthlyReward, pricing, disabled = false }) {
  const loyalty = customer?.loyalty;
  const fresh = loyalty?.month === loyaltyMonth().key;
  const completed = fresh ? loyalty.completedOrders : 0;
  const available = fresh && loyalty.monthlyRewardAvailable;
  const balance = Number(customer?.points || 0);
  return <View style={s.card}>
    <Text style={s.title}>Your rewards</Text>
    <Text style={s.copy}>{completed} / 10 completed orders this month</Text>
    <View style={s.track} accessible accessibilityLabel={`${completed} of 10 completed orders`}><View style={[s.progress, { width: `${Math.min(completed, 10) * 10}%` }]} /></View>
    <Text style={s.copy}>{available ? 'Your 2,000 FCFA meal reward + free delivery is ready.' : fresh && loyalty.monthlyRewardUsed ? 'Monthly reward used or reserved on an order.' : 'Complete 10 orders to unlock up to 2,000 FCFA off your next order + free delivery.'}</Text>
    <Text style={s.hint}>One reward per calendar month. Use it before month-end (Cameroon time). Pay any meal amount above 2,000 FCFA.</Text>
    <Text style={s.title}>{balance} points = {fcfa(balance)}</Text>
    <Text style={s.hint}>Earn 50 points per completed order. Redeem from a balance of 1,000 points against meals or delivery. Points carry over each month.</Text>
    {setUsePoints && <>
      <View style={s.row}><Text style={s.copy}>Use monthly meal + delivery reward</Text><Switch accessibilityLabel="Use monthly reward" value={Boolean(useMonthlyReward && available)} disabled={disabled || !available} onValueChange={setUseMonthlyReward} /></View>
      <View style={s.row}><Text style={s.copy}>Use points ({pricing?.pointsRedeemed || 0} applied)</Text><Switch accessibilityLabel="Use points" value={Boolean(usePoints && balance >= loyaltyRules.minimumRedemption)} disabled={disabled || balance < loyaltyRules.minimumRedemption} onValueChange={setUsePoints} /></View>
      <RewardSavings pricing={pricing} />
    </>}
  </View>;
}
const s = StyleSheet.create({ card: { marginVertical: 16, marginHorizontal: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: '#fed7aa', backgroundColor: '#fff7ed', borderRadius: 16 }, title: { fontSize: 16, fontWeight: '600', color: '#171B25' }, copy: { fontSize: 14, flexShrink: 1, color: '#171B25' }, hint: { fontSize: 12, lineHeight: 18, color: '#717680' }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, track: { height: 6, borderRadius: 3, backgroundColor: '#fed7aa', overflow: 'hidden' }, progress: { height: 6, backgroundColor: tokens.colors.primary }, saving: { fontSize: 13, color: '#15803d', flexShrink: 1 } });
