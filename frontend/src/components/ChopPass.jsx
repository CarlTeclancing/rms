import { useEffect, useState } from 'react';
import { Ticket } from 'lucide-react';
import { endpoints } from '../services/api.js';
import ChopPassCalendar from './ChopPassCalendar.jsx';

export default function ChopPass({ customer, language = 'en' }) {
  const [plans, setPlans] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [quote, setQuote] = useState(null);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [mealId, setMealId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [days, setDays] = useState([]);
  const [window, setWindow] = useState('');
  const [address, setAddress] = useState(customer?.address || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(null);
  const [editTime, setEditTime] = useState('');
  const [editMeal, setEditMeal] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [selections, setSelections] = useState({});
  const [addresses, setAddresses] = useState([]);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [newAddress, setNewAddress] = useState({ label: '', line: '', zone: '' });
  useEffect(() => {
    let live = true;
    endpoints.chopPassPlans().then(({ data }) => { if (live) setPlans(data); }).catch(() => { if (live) setMessage('Could not load plans.'); });
    if (customer?.id) {
      endpoints.chopPassSubscriptions().then(({ data }) => { if (live) setSubscriptions(data); }).catch(() => {});
      endpoints.chopPassAddresses().then(({ data }) => { if (live) setAddresses(data); }).catch(() => {});
    }
    return () => { live = false; };
  }, [customer?.id]);
  const choose = plan => {
    setSelected(plan);
    setSelections({});
    setRequestId(crypto.randomUUID());
    setQuote(null);
    endpoints.chopPassQuote(plan.id).then(({ data }) => setQuote(data)).catch(() => setMessage('Could not calculate the current total.'));
    setMealId(plan.meals?.[0]?.menuItemId || '');
    setDays(plan.rules?.deliveryDays || [1, 2, 3, 4, 5]);
    setWindow(plan.rules?.timeWindows?.[0] || '');
    setMessage('');
  };
  const submit = async event => {
    event.preventDefault();
    if (!customer?.id) return setMessage('Sign in to purchase ChopPass.');
    setBusy(true); setMessage('');
    try {
      const { data } = await endpoints.createChopPassOrder({ requestId, chopPass: { planId: selected.id, menuItemId: mealId, startDate, deliveryDays: days, timeWindow: window, address, recipientName, recipientPhone, selections: Object.entries(selections).map(([key, choice]) => ({ date: key.slice(0, 10), baseTimeSlot: key.slice(11), ...choice })) } });
      setMessage(`Order ${data.orderNo} received. The restaurant will confirm it before your plan activates.`);
      setSelected(null);
    } catch (error) { setMessage(error.response?.data?.message || 'Could not place your order.'); }
    finally { setBusy(false); }
  };
  const saveDelivery = async subscription => {
    setBusy(true); setMessage('');
    try {
      await endpoints.editChopPassDelivery(subscription.id, editing, { timeSlot: editTime, menuItemId: editMeal, ...(editAddress ? { addressId: editAddress } : {}) });
      const { data } = await endpoints.chopPassSubscriptions(); setSubscriptions(data); setEditing(null);
      setMessage(language === 'fr' ? 'Livraison mise à jour.' : 'Delivery updated.');
    } catch (error) { setMessage(error.response?.data?.message || 'Could not update delivery.'); }
    finally { setBusy(false); }
  };
  const applyFuture = async subscription => {
    setBusy(true); setMessage('');
    try {
      const { data } = await endpoints.applyChopPassRecurring(subscription.id, { timeSlot: editTime, menuItemId: editMeal, ...(editAddress ? { addressId: editAddress } : {}) });
      setSubscriptions((await endpoints.chopPassSubscriptions()).data); setEditing(null);
      setMessage(`${data.length} future deliveries updated.`);
    } catch (error) { setMessage(error.response?.data?.message || 'Could not update future deliveries.'); }
    finally { setBusy(false); }
  };
  const saveAddress = async event => {
    event.preventDefault(); setBusy(true); setMessage('');
    try { const { data } = await endpoints.createChopPassAddress(newAddress); setAddresses([data, ...addresses]); setNewAddress({ label: '', line: '', zone: '' }); setMessage(language === 'fr' ? 'Adresse enregistrée.' : 'Address saved.'); }
    catch (error) { setMessage(error.response?.data?.message || 'Could not save address.'); }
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
  return <section className="space-y-5">
    <div className="rounded-2xl bg-white p-6"><h1 className="flex items-center gap-2 text-2xl font-black"><Ticket /> ChopPass</h1><p className="mt-1 text-stone-600">Pay once. Chop every day.</p></div>
    {message && <p role="status" className="rounded-xl bg-white p-4 text-sm">{message}</p>}
    {customer?.id && <form onSubmit={saveAddress} className="grid gap-2 rounded-2xl bg-white p-4 sm:grid-cols-4"><h2 className="sm:col-span-4 font-bold">{language === 'fr' ? 'Ajouter une adresse de livraison' : 'Add delivery address'}</h2><input className="rounded border p-2" aria-label="Address label" placeholder="Home" value={newAddress.label} onChange={e => setNewAddress({ ...newAddress, label: e.target.value })} /><input required className="rounded border p-2" aria-label="Address" placeholder="Street and building" value={newAddress.line} onChange={e => setNewAddress({ ...newAddress, line: e.target.value })} /><input required className="rounded border p-2" aria-label="Delivery zone" placeholder="Delivery zone" value={newAddress.zone} onChange={e => setNewAddress({ ...newAddress, zone: e.target.value })} /><button disabled={busy} className="btn-primary">{language === 'fr' ? 'Enregistrer' : 'Save address'}</button></form>}
    {subscriptions.map(subscription => <div key={subscription.id} className="rounded-2xl bg-white p-5"><h2 className="font-bold">{subscription.planSnapshot.name}</h2><p>{subscription.status} · {subscription.delivered} / {subscription.allocated} {language === 'fr' ? 'repas livrés' : 'meals delivered'}</p><ChopPassCalendar deliveries={subscription.deliveries} language={language} renderDelivery={delivery => <div className="rounded bg-red-50 p-1"><strong>{new Date(delivery.scheduledAt).toLocaleTimeString(language === 'fr' ? 'fr-CM' : 'en-CM', { timeZone: 'Africa/Douala', hour: '2-digit', minute: '2-digit' })}</strong><p>{delivery.status}</p>{delivery.status === 'SCHEDULED' && <button className="underline" onClick={() => { setEditing(delivery.id); setEditTime(new Date(+new Date(delivery.scheduledAt) + 3600000).toISOString().slice(11, 16)); setEditMeal(delivery.menuItemId); setEditAddress(delivery.addressId || ""); }}>{language === 'fr' ? 'Modifier' : 'Edit'}</button>}{editing === delivery.id && <div className="mt-2 space-y-1"><input aria-label="Delivery time" type="time" min="10:00" max="18:30" step="1800" className="w-full rounded border p-1" value={editTime} onChange={e => setEditTime(e.target.value)} /><select aria-label="Meal" className="w-full rounded border p-1" value={editMeal} onChange={e => setEditMeal(e.target.value)}>{subscription.planSnapshot.eligibleMealIds?.map(id => <option key={id} value={id}>{subscription.planSnapshot.eligibleMeals?.find(meal => meal.id === id)?.name || id}</option>)}</select><select aria-label="Delivery address" className="w-full rounded border p-1" value={editAddress} onChange={e => setEditAddress(e.target.value)}>{addresses.map(a => <option key={a.id} value={a.id}>{a.label}: {a.line}</option>)}</select><button disabled={busy} className="btn-primary" onClick={() => saveDelivery(subscription)}>Save</button><button disabled={busy} className="rounded border px-2 py-1" onClick={() => applyFuture(subscription)}>Apply to future</button></div>}</div>} /></div>)}
    <div className="grid gap-4 sm:grid-cols-2">{plans.map(plan => <article key={plan.id} className="rounded-2xl bg-white p-5 shadow-sm">{plan.imageUrl && <img className="mb-3 h-32 w-full rounded-xl object-cover" src={plan.imageUrl} alt="" loading="lazy" />}<p className="text-xs font-bold text-red-600">{plan.category}</p><h2 className="text-lg font-black">{plan.name}</h2><p className="text-sm text-stone-600">{plan.description}</p><p className="mt-2 font-bold">{Number(plan.price).toLocaleString()} FCFA · {plan.mealCount} meals / {plan.durationDays} days</p><button className="btn-primary mt-3" onClick={() => choose(plan)}>Choose this plan</button></article>)}</div>
    {!plans.length && <p className="rounded-2xl bg-white p-5">No ChopPass plans are available yet.</p>}
    {selected && quote && <p className="rounded-xl bg-white p-4 font-bold">Plan {quote.subtotal.toLocaleString()} FCFA + delivery {quote.deliveryFee.toLocaleString()} FCFA = {quote.total.toLocaleString()} FCFA total</p>}
    {selected && <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-5"><h2 className="text-lg font-bold">Configure {selected.name}</h2><label className="block">Meal<select className="mt-1 w-full rounded-lg border p-2" value={mealId} onChange={event => setMealId(event.target.value)}>{selected.meals.map(row => <option key={row.menuItemId} value={row.menuItemId}>{row.menuItem.name}</option>)}</select></label><label className="block">Start date<input className="mt-1 w-full rounded-lg border p-2" type="date" required value={startDate} onChange={event => setStartDate(event.target.value)} /></label><label className="block">Delivery window<select className="mt-1 w-full rounded-lg border p-2" value={window} onChange={event => { setWindow(event.target.value); setSelections({}); }}>{(selected.rules?.timeWindows || []).map(value => <option key={value}>{value}</option>)}</select></label><fieldset><legend>Delivery days</legend><div className="flex flex-wrap gap-3">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((name, index) => <label key={name}><input type="checkbox" checked={days.includes(index)} disabled={Array.isArray(selected.rules?.deliveryDays) && !selected.rules.deliveryDays.includes(index)} onChange={() => setDays(days.includes(index) ? days.filter(day => day !== index) : [...days, index])} /> {name}</label>)}</div></fieldset><label className="block">Delivery address<input className="mt-1 w-full rounded-lg border p-2" required value={address} onChange={event => setAddress(event.target.value)} /></label><div className="space-y-2"><h3 className="font-semibold">Meals by date</h3>{dates.map(date => <div key={date} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-3"><span>{date.slice(0, 10)} · {date.slice(11)}</span><select aria-label={`Meal for ${date}`} className="rounded border p-2" value={selections[date]?.menuItemId || mealId} onChange={e => setSelections({ ...selections, [date]: { ...selections[date], menuItemId: e.target.value } })}>{selected.meals.map(row => <option key={row.menuItemId} value={row.menuItemId}>{row.menuItem.name}</option>)}</select><input aria-label={`Time for ${date}`} type="time" min="10:00" max="18:30" step="1800" className="rounded border p-2" value={selections[date]?.timeSlot || date.slice(11)} onChange={e => setSelections({ ...selections, [date]: { ...selections[date], timeSlot: e.target.value } })} /><select aria-label={`Address for ${date}`} className="rounded border p-2" value={selections[date]?.addressId || ""} onChange={e => setSelections({ ...selections, [date]: { ...selections[date], addressId: e.target.value } })}><option value="">Default address</option>{addresses.map(a => <option key={a.id} value={a.id}>{a.label}: {a.line}</option>)}</select><input aria-label={`Recipient for ${date}`} className="rounded border p-2" placeholder="Recipient name" value={selections[date]?.recipientName || ""} onChange={e => setSelections({ ...selections, [date]: { ...selections[date], recipientName: e.target.value } })} /><input aria-label={`Recipient phone for ${date}`} className="rounded border p-2" placeholder="Recipient phone" value={selections[date]?.recipientPhone || ""} onChange={e => setSelections({ ...selections, [date]: { ...selections[date], recipientPhone: e.target.value } })} /></div>)}</div><label className="block">Default recipient<input className="mt-1 w-full rounded-lg border p-2" value={recipientName} onChange={e => setRecipientName(e.target.value)} /></label><label className="block">Default recipient phone<input className="mt-1 w-full rounded-lg border p-2" value={recipientPhone} onChange={e => setRecipientPhone(e.target.value)} /></label><button className="btn-primary" disabled={busy || !days.length}>{busy ? 'Submitting…' : 'Place ChopPass order'}</button></form>}
  </section>;
}
