import { useEffect, useState } from 'react';
import { View, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import { Text, TextInput } from './Typography';
import { api } from './api';

const red = '#D71920';
const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const card = { backgroundColor: '#fff', borderRadius: 18, padding: 18, marginBottom: 14 };
const field = { backgroundColor: '#fff', borderColor: '#D1D5DB', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 6, marginBottom: 12 };

export default function ChopPass({ customer, language }) {
  const [plans, setPlans] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [quote, setQuote] = useState(null);
  const [requestId, setRequestId] = useState(() => `${Date.now()}-${Math.random().toString(36).slice(2, 14)}`);
  const [mealId, setMealId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [days, setDays] = useState([]);
  const [window, setWindow] = useState('');
  const [address, setAddress] = useState(customer?.address || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api.chopPassPlans().then(data => { if (live) setPlans(data); }).catch(() => { if (live) setMessage('Could not load ChopPass plans.'); });
    if (customer?.id) api.chopPassSubscriptions().then(data => { if (live) setSubscriptions(data); }).catch(() => {});
    return () => { live = false; };
  }, [customer?.id]);
  const choose = plan => {
    setSelected(plan); setMealId(plan.meals?.[0]?.menuItemId || '');
    setRequestId(`${Date.now()}-${Math.random().toString(36).slice(2, 14)}`);
    setQuote(null);
    api.chopPassQuote(plan.id).then(setQuote).catch(() => setMessage('Could not calculate the current total.'));
    setDays(plan.rules?.deliveryDays || [1, 2, 3, 4, 5]);
    setWindow(plan.rules?.timeWindows?.[0] || ''); setMessage('');
  };
  const submit = async () => {
    if (!customer?.id) return setMessage('Sign in to purchase ChopPass.');
    setBusy(true); setMessage('');
    try {
      const order = await api.createChopPassOrder({ requestId, chopPass: { planId: selected.id, menuItemId: mealId, startDate, deliveryDays: days, timeWindow: window, address } });
      setMessage(`Order ${order.orderNo} received. The restaurant will confirm it before your plan activates.`);
      setSelected(null);
    } catch (error) { setMessage(error.message || 'Could not place the order.'); }
    finally { setBusy(false); }
  };
  return <View style={{ padding: 16 }}>
    <View style={card}><Text style={{ fontSize: 24, fontWeight: '700' }}>🎟 ChopPass</Text><Text>Pay once. Chop every day.</Text></View>
    {!!message && <View style={card}><Text>{message}</Text></View>}
    {subscriptions.map(row => <View key={row.id} style={card}><Text style={{ fontWeight: '700' }}>{row.planSnapshot.name}</Text><Text>{row.status} · {row.delivered}/{row.allocated} meals delivered</Text><Text>Next: {row.deliveries.find(d => d.status === 'SCHEDULED')?.scheduledAt?.slice(0, 10) || 'No upcoming delivery'}</Text></View>)}
    {plans.map(plan => <View key={plan.id} style={card}><Text style={{ color: red }}>{plan.category}</Text><Text style={{ fontSize: 18, fontWeight: '700' }}>{plan.name}</Text><Text>{plan.description}</Text><Text>{Number(plan.price).toLocaleString()} FCFA · {plan.mealCount} meals / {plan.durationDays} days</Text><Pressable onPress={() => choose(plan)} style={{ backgroundColor: red, borderRadius: 8, padding: 12, marginTop: 12 }}><Text style={{ color: '#fff', textAlign: 'center' }}>Choose this plan</Text></Pressable></View>)}
    {!plans.length && <View style={card}><Text>No ChopPass plans are available yet.</Text></View>}
    {selected && quote && <View style={card}><Text>Plan {quote.subtotal.toLocaleString()} FCFA + delivery {quote.deliveryFee.toLocaleString()} FCFA = {quote.total.toLocaleString()} FCFA total</Text></View>}
    {selected && <View style={card}><Text style={{ fontSize: 18, fontWeight: '700' }}>Configure {selected.name}</Text><Text style={{ marginTop: 12 }}>Meal</Text><ScrollView horizontal>{selected.meals.map(row => <Pressable key={row.menuItemId} onPress={() => setMealId(row.menuItemId)} style={{ padding: 10, borderWidth: 1, borderColor: mealId === row.menuItemId ? red : '#D1D5DB', borderRadius: 8, marginRight: 8 }}><Text>{row.menuItem.name}</Text></Pressable>)}</ScrollView><Text style={{ marginTop: 12 }}>Start date (YYYY-MM-DD)</Text><TextInput value={startDate} onChangeText={setStartDate} placeholder="2027-01-04" style={field} /><Text>Delivery days</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{dayNames.map((name, index) => <Pressable key={name} disabled={Array.isArray(selected.rules?.deliveryDays) && !selected.rules.deliveryDays.includes(index)} onPress={() => setDays(days.includes(index) ? days.filter(day => day !== index) : [...days, index])} style={{ padding: 9, margin: 3, borderRadius: 8, backgroundColor: days.includes(index) ? red : '#E5E7EB' }}><Text style={{ color: days.includes(index) ? '#fff' : '#111' }}>{name}</Text></Pressable>)}</View><Text style={{ marginTop: 12 }}>Delivery window</Text><ScrollView horizontal>{(selected.rules?.timeWindows || []).map(value => <Pressable key={value} onPress={() => setWindow(value)} style={{ padding: 10, marginRight: 8, borderWidth: 1, borderColor: window === value ? red : '#D1D5DB', borderRadius: 8 }}><Text>{value}</Text></Pressable>)}</ScrollView><Text style={{ marginTop: 12 }}>Address</Text><TextInput value={address} onChangeText={setAddress} style={field} /><Pressable disabled={busy || !days.length || !startDate || !address} onPress={submit} style={{ backgroundColor: red, opacity: busy ? 0.5 : 1, borderRadius: 8, padding: 12 }}><Text style={{ color: '#fff', textAlign: 'center' }}>{busy ? 'Submitting…' : 'Place ChopPass order'}</Text></Pressable></View>}
  </View>;
}
