import { useEffect, useState } from 'react';
import { View, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import { Text, TextInput } from './Typography';
import { api } from './api';
import ChopPassCalendar from './ChopPassCalendar';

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
  const [editing, setEditing] = useState(null);
  const [editTime, setEditTime] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editMeal, setEditMeal] = useState('');
  const [selections, setSelections] = useState({});
  const [addresses, setAddresses] = useState([]);
  const [newAddress, setNewAddress] = useState({ label: '', line: '', zone: '' });
  useEffect(() => {
    let live = true;
    api.chopPassPlans().then(data => { if (live) setPlans(data); }).catch(() => { if (live) setMessage('Could not load ChopPass plans.'); });
    if (customer?.id) {
      api.chopPassSubscriptions().then(data => { if (live) setSubscriptions(data); }).catch(() => {});
      api.chopPassAddresses().then(data => { if (live) setAddresses(data); }).catch(() => {});
    }
    return () => { live = false; };
  }, [customer?.id]);
  const choose = plan => {
    setSelected(plan); setSelections({}); setMealId(plan.meals?.[0]?.menuItemId || '');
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
      const order = await api.createChopPassOrder({ requestId, chopPass: { planId: selected.id, menuItemId: mealId, startDate, deliveryDays: days, timeWindow: window, address, selections: Object.entries(selections).map(([key, choice]) => ({ date: key.slice(0, 10), baseTimeSlot: key.slice(11), ...choice })) } });
      setMessage(`Order ${order.orderNo} received. The restaurant will confirm it before your plan activates.`);
      setSelected(null);
    } catch (error) { setMessage(error.message || 'Could not place the order.'); }
    finally { setBusy(false); }
  };
  const saveDelivery = async subscription => {
    setBusy(true);
    try {
      await api.editChopPassDelivery(subscription.id, editing, { timeSlot: editTime, menuItemId: editMeal, ...(editAddress ? { addressId: editAddress } : {}) });
      setSubscriptions(await api.chopPassSubscriptions()); setEditing(null);
      setMessage(language === 'fr' ? 'Livraison mise à jour.' : 'Delivery updated.');
    } catch (error) { setMessage(error.message || 'Could not update delivery.'); }
    finally { setBusy(false); }
  };
  const applyFuture = async subscription => {
    setBusy(true);
    try {
      const rows = await api.applyChopPassRecurring(subscription.id, { timeSlot: editTime, menuItemId: editMeal, ...(editAddress ? { addressId: editAddress } : {}) });
      setSubscriptions(await api.chopPassSubscriptions()); setEditing(null);
      setMessage(`${rows.length} future deliveries updated.`);
    } catch (error) { setMessage(error.message || 'Could not update future deliveries.'); }
    finally { setBusy(false); }
  };
  const saveAddress = async () => {
    setBusy(true);
    try { const saved = await api.createChopPassAddress(newAddress); setAddresses([saved, ...addresses]); setNewAddress({ label: '', line: '', zone: '' }); setMessage(language === 'fr' ? 'Adresse enregistrée.' : 'Address saved.'); }
    catch (error) { setMessage(error.message || 'Could not save address.'); }
    finally { setBusy(false); }
  };
  const dates = [];
  if (selected && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    const start = new Date(`${startDate}T00:00:00Z`);
    const target = Math.ceil(selected.mealCount / (selected.mealsPerDelivery || 1));
    const times = selected.rules?.defaultTimeSlots || [window.slice(0, 5)];
    if (Number.isFinite(+start)) for (let offset = 0; offset < selected.durationDays && dates.length < target; offset++) {
      const date = new Date(+start + offset * 86400000);
      if (days.includes(date.getUTCDay())) for (const time of times) if (dates.length < target) dates.push(`${date.toISOString().slice(0, 10)}@${time}`);
    }
  }
  return <View style={{ padding: 16 }}>
    <View style={card}><Text style={{ fontSize: 24, fontWeight: '700' }}>🎟 ChopPass</Text><Text>Pay once. Chop every day.</Text></View>
    {!!message && <View style={card}><Text>{message}</Text></View>}
    {customer?.id && <View style={card}><Text style={{ fontWeight: '700' }}>{language === 'fr' ? 'Ajouter une adresse' : 'Add delivery address'}</Text><TextInput style={field} placeholder="Label" value={newAddress.label} onChangeText={value => setNewAddress({ ...newAddress, label: value })} /><TextInput style={field} placeholder="Street and building" value={newAddress.line} onChangeText={value => setNewAddress({ ...newAddress, line: value })} /><TextInput style={field} placeholder="Delivery zone" value={newAddress.zone} onChangeText={value => setNewAddress({ ...newAddress, zone: value })} /><Pressable disabled={busy || !newAddress.line || !newAddress.zone} onPress={saveAddress} style={{ backgroundColor: red, padding: 10, borderRadius: 8 }}><Text style={{ color: '#fff' }}>Save address</Text></Pressable></View>}
    {subscriptions.map(row => <View key={row.id} style={card}><Text style={{ fontWeight: '700' }}>{row.planSnapshot.name}</Text><Text>{row.status} · {row.delivered}/{row.allocated} {language === 'fr' ? 'repas livrés' : 'meals delivered'}</Text><ChopPassCalendar deliveries={row.deliveries} language={language} renderDelivery={d => <View><Text style={{ fontSize: 10 }}>{new Date(d.scheduledAt).toLocaleTimeString(language === 'fr' ? 'fr-CM' : 'en-CM', { timeZone: 'Africa/Douala', hour: '2-digit', minute: '2-digit' })}</Text><Text style={{ fontSize: 10 }}>{d.status}</Text>{d.status === 'SCHEDULED' && <Pressable onPress={() => { setEditing(d.id); setEditTime(new Date(+new Date(d.scheduledAt) + 3600000).toISOString().slice(11, 16)); setEditAddress(d.addressId || ""); setEditMeal(d.menuItemId); }}><Text style={{ color: red, fontSize: 10 }}>Edit</Text></Pressable>}{editing === d.id && <View><TextInput value={editTime} onChangeText={setEditTime} placeholder="HH:MM" style={field} /><ScrollView horizontal>{row.planSnapshot.eligibleMealIds?.map(id => <Pressable key={id} onPress={() => setEditMeal(id)} style={{ padding: 8, borderWidth: 1, borderColor: editMeal === id ? red : "#ddd" }}><Text>{row.planSnapshot.eligibleMeals?.find(meal => meal.id === id)?.name || id}</Text></Pressable>)}</ScrollView><ScrollView horizontal>{addresses.map(a => <Pressable key={a.id} onPress={() => setEditAddress(a.id)} style={{ padding: 8, borderWidth: 1, borderColor: editAddress === a.id ? red : "#ddd" }}><Text>{a.label}</Text></Pressable>)}</ScrollView><Pressable disabled={busy} onPress={() => saveDelivery(row)} style={{ backgroundColor: red, padding: 8 }}><Text style={{ color: '#fff' }}>Save</Text></Pressable><Pressable disabled={busy} onPress={() => applyFuture(row)} style={{ padding: 8 }}><Text style={{ color: red }}>Apply to future</Text></Pressable></View>}</View>} /></View>)}
    {plans.map(plan => <View key={plan.id} style={card}><Text style={{ color: red }}>{plan.category}</Text><Text style={{ fontSize: 18, fontWeight: '700' }}>{plan.name}</Text><Text>{plan.description}</Text><Text>{Number(plan.price).toLocaleString()} FCFA · {plan.mealCount} meals / {plan.durationDays} days</Text><Pressable onPress={() => choose(plan)} style={{ backgroundColor: red, borderRadius: 8, padding: 12, marginTop: 12 }}><Text style={{ color: '#fff', textAlign: 'center' }}>Choose this plan</Text></Pressable></View>)}
    {!plans.length && <View style={card}><Text>No ChopPass plans are available yet.</Text></View>}
    {selected && quote && <View style={card}><Text>Plan {quote.subtotal.toLocaleString()} FCFA + delivery {quote.deliveryFee.toLocaleString()} FCFA = {quote.total.toLocaleString()} FCFA total</Text></View>}
    {selected && <View style={card}><Text style={{ fontSize: 18, fontWeight: '700' }}>Configure {selected.name}</Text><Text style={{ marginTop: 12 }}>Meal</Text><ScrollView horizontal>{selected.meals.map(row => <Pressable key={row.menuItemId} onPress={() => setMealId(row.menuItemId)} style={{ padding: 10, borderWidth: 1, borderColor: mealId === row.menuItemId ? red : '#D1D5DB', borderRadius: 8, marginRight: 8 }}><Text>{row.menuItem.name}</Text></Pressable>)}</ScrollView><Text style={{ marginTop: 12 }}>Start date (YYYY-MM-DD)</Text><TextInput value={startDate} onChangeText={setStartDate} placeholder="2027-01-04" style={field} /><Text>Delivery days</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{dayNames.map((name, index) => <Pressable key={name} disabled={Array.isArray(selected.rules?.deliveryDays) && !selected.rules.deliveryDays.includes(index)} onPress={() => setDays(days.includes(index) ? days.filter(day => day !== index) : [...days, index])} style={{ padding: 9, margin: 3, borderRadius: 8, backgroundColor: days.includes(index) ? red : '#E5E7EB' }}><Text style={{ color: days.includes(index) ? '#fff' : '#111' }}>{name}</Text></Pressable>)}</View><Text style={{ marginTop: 12 }}>Delivery window</Text><ScrollView horizontal>{(selected.rules?.timeWindows || []).map(value => <Pressable key={value} onPress={() => { setWindow(value); setSelections({}); }} style={{ padding: 10, marginRight: 8, borderWidth: 1, borderColor: window === value ? red : '#D1D5DB', borderRadius: 8 }}><Text>{value}</Text></Pressable>)}</ScrollView><Text style={{ marginTop: 12 }}>Address</Text><TextInput value={address} onChangeText={setAddress} style={field} /><Text style={{ fontWeight: "700", marginTop: 12 }}>Meals by date</Text>{dates.map(date => <View key={date} style={{ borderTopWidth: 1, borderColor: "#eee", paddingVertical: 8 }}><Text>{date.slice(0, 10)} · {date.slice(11)}</Text><ScrollView horizontal>{selected.meals.map(row => <Pressable key={row.menuItemId} onPress={() => setSelections({ ...selections, [date]: { ...selections[date], menuItemId: row.menuItemId } })} style={{ padding: 8, borderWidth: 1, borderColor: (selections[date]?.menuItemId || mealId) === row.menuItemId ? red : "#ddd" }}><Text>{row.menuItem.name}</Text></Pressable>)}</ScrollView><ScrollView horizontal>{addresses.map(a => <Pressable key={a.id} onPress={() => setSelections({ ...selections, [date]: { ...selections[date], addressId: a.id } })} style={{ padding: 8, borderWidth: 1, borderColor: selections[date]?.addressId === a.id ? red : "#ddd" }}><Text>{a.label}: {a.line}</Text></Pressable>)}</ScrollView><TextInput value={selections[date]?.timeSlot || date.slice(11)} onChangeText={value => setSelections({ ...selections, [date]: { ...selections[date], timeSlot: value } })} placeholder="HH:MM" style={field} /></View>)}<Pressable disabled={busy || !days.length || !startDate || !address} onPress={submit} style={{ backgroundColor: red, opacity: busy ? 0.5 : 1, borderRadius: 8, padding: 12 }}><Text style={{ color: '#fff', textAlign: 'center' }}>{busy ? 'Submitting…' : 'Place ChopPass order'}</Text></Pressable></View>}
  </View>;
}
