import { useState } from 'react';
import { View, Switch, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Typography';
import { fcfa } from '../../shared/orderExperience';
import { loyaltyMonth, loyaltyRules } from '../../shared/loyalty';
import tokens from '../../shared/designTokens.json';

export function RewardSavings({ pricing = {} }) {
  return <View style={{ gap: 6 }}>{[['Monthly meal reward', pricing.mealDiscount], ['Free delivery reward', pricing.deliveryDiscount], ['Points redeemed', pricing.pointsRedeemed]].filter(([, amount]) => Number(amount) > 0).map(([label, amount]) => <View key={label} style={s.row}><Text style={s.saving}>{label}</Text><Text style={s.saving}>−{fcfa(amount)}</Text></View>)}</View>;
}

export default function LoyaltyCard({ customer, usePoints, setUsePoints, useMonthlyReward, setUseMonthlyReward, pricing, disabled = false, collapsible = false }) {
  const loyalty = customer?.loyalty;
  const fresh = loyalty?.month === loyaltyMonth().key;
  const completed = fresh ? loyalty.completedOrders : 0;
  const available = fresh && loyalty.monthlyRewardAvailable;
  const balance = Number(customer?.points || 0);
  const [expanded, setExpanded] = useState(false);
  return <View style={s.card}>
    {collapsible ? (
      <Pressable accessibilityRole="button" accessibilityLabel="Your rewards details" accessibilityState={{ expanded }} style={s.disclosure} onPress={() => setExpanded(value => !value)}>
        <View style={s.disclosureCopy}>
          <Text style={s.title}>Your rewards</Text>
          <Text style={s.copy}>{completed} / {loyaltyRules.monthlyTarget} orders this month · {balance} points</Text>
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color="#171B25" />
      </Pressable>
    ) : <Text style={s.title}>Your rewards</Text>}
    {(!collapsible || expanded) && <View style={s.details}>
      <Text style={s.copy}>{completed} / {loyaltyRules.monthlyTarget} completed orders this month</Text>
      <View style={s.track} accessible accessibilityLabel={`${completed} of ${loyaltyRules.monthlyTarget} completed orders`}><View style={[s.progress, { width: `${Math.min(completed, loyaltyRules.monthlyTarget) * 100 / loyaltyRules.monthlyTarget}%` }]} /></View>
      <Text style={s.copy}>{available ? 'Your 2,000 FCFA meal reward + free delivery is ready.' : fresh && loyalty.monthlyRewardUsed ? 'Monthly reward used or reserved on an order.' : 'Complete 10 orders to unlock up to 2,000 FCFA off your next order + free delivery.'}</Text>
      <Text style={s.hint}>One reward per calendar month. Use it before month-end (Cameroon time). Pay any meal amount above 2,000 FCFA.</Text>
      <Text style={s.title}>{balance} points = {fcfa(balance)}</Text>
      <Text style={s.hint}>Earn 50 points per delivered order, or 100 with an active ChopPass. Redeem from a balance of 1,000 points against meals or delivery. Points carry over each month.</Text>
      {setUsePoints && <>
        <View style={s.row}><Text style={s.copy}>Use monthly meal + delivery reward</Text><Switch accessibilityLabel="Use monthly reward" value={Boolean(useMonthlyReward && available)} disabled={disabled || !available} onValueChange={setUseMonthlyReward} /></View>
        <View style={s.row}><Text style={s.copy}>Use points ({pricing?.pointsRedeemed || 0} applied)</Text><Switch accessibilityLabel="Use points" value={Boolean(usePoints && balance >= loyaltyRules.minimumRedemption)} disabled={disabled || balance < loyaltyRules.minimumRedemption} onValueChange={setUsePoints} /></View>
        <RewardSavings pricing={pricing} />
      </>}
    </View>}
  </View>;
}
const s = StyleSheet.create({ card: { marginVertical: 16, marginHorizontal: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: '#fed7aa', backgroundColor: '#fff7ed', borderRadius: 16 }, disclosure: { minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, disclosureCopy: { flex: 1, gap: 4 }, details: { gap: 12 }, title: { fontSize: 16, fontWeight: '600', color: '#171B25' }, copy: { fontSize: 14, flexShrink: 1, color: '#171B25' }, hint: { fontSize: 12, lineHeight: 18, color: '#717680' }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, track: { height: 6, borderRadius: 3, backgroundColor: '#fed7aa', overflow: 'hidden' }, progress: { height: 6, backgroundColor: tokens.colors.primary }, saving: { fontSize: 13, color: '#15803d', flexShrink: 1 } });
