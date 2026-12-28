import { useEffect, useState } from 'react';
import { Ticket } from 'lucide-react';
import { endpoints } from '../services/api.js';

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
  useEffect(() => {
    let live = true;
    endpoints.chopPassPlans().then(({ data }) => { if (live) setPlans(data); }).catch(() => { if (live) setMessage('Could not load plans.'); });
    if (customer?.id) endpoints.chopPassSubscriptions().then(({ data }) => { if (live) setSubscriptions(data); }).catch(() => {});
    return () => { live = false; };
  }, [customer?.id]);
  const choose = plan => {
    setSelected(plan);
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
      const { data } = await endpoints.createChopPassOrder({ requestId, chopPass: { planId: selected.id, menuItemId: mealId, startDate, deliveryDays: days, timeWindow: window, address } });
      setMessage(`Order ${data.orderNo} received. The restaurant will confirm it before your plan activates.`);
      setSelected(null);
    } catch (error) { setMessage(error.response?.data?.message || 'Could not place your order.'); }
    finally { setBusy(false); }
  };
  return <section className="space-y-5">
    <div className="rounded-2xl bg-white p-6"><h1 className="flex items-center gap-2 text-2xl font-black"><Ticket /> ChopPass</h1><p className="mt-1 text-stone-600">Pay once. Chop every day.</p></div>
    {message && <p role="status" className="rounded-xl bg-white p-4 text-sm">{message}</p>}
    {subscriptions.map(subscription => <div key={subscription.id} className="rounded-2xl bg-white p-5"><h2 className="font-bold">{subscription.planSnapshot.name}</h2><p>{subscription.status} · {subscription.delivered} / {subscription.allocated} meals delivered</p><p className="text-sm text-stone-600">Next: {subscription.deliveries.find(d => d.status === 'SCHEDULED')?.scheduledAt?.slice(0, 10) || 'No upcoming delivery'}</p></div>)}
    <div className="grid gap-4 sm:grid-cols-2">{plans.map(plan => <article key={plan.id} className="rounded-2xl bg-white p-5 shadow-sm">{plan.imageUrl && <img className="mb-3 h-32 w-full rounded-xl object-cover" src={plan.imageUrl} alt="" loading="lazy" />}<p className="text-xs font-bold text-red-600">{plan.category}</p><h2 className="text-lg font-black">{plan.name}</h2><p className="text-sm text-stone-600">{plan.description}</p><p className="mt-2 font-bold">{Number(plan.price).toLocaleString()} FCFA · {plan.mealCount} meals / {plan.durationDays} days</p><button className="btn-primary mt-3" onClick={() => choose(plan)}>Choose this plan</button></article>)}</div>
    {!plans.length && <p className="rounded-2xl bg-white p-5">No ChopPass plans are available yet.</p>}
    {selected && quote && <p className="rounded-xl bg-white p-4 font-bold">Plan {quote.subtotal.toLocaleString()} FCFA + delivery {quote.deliveryFee.toLocaleString()} FCFA = {quote.total.toLocaleString()} FCFA total</p>}
    {selected && <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-5"><h2 className="text-lg font-bold">Configure {selected.name}</h2><label className="block">Meal<select className="mt-1 w-full rounded-lg border p-2" value={mealId} onChange={event => setMealId(event.target.value)}>{selected.meals.map(row => <option key={row.menuItemId} value={row.menuItemId}>{row.menuItem.name}</option>)}</select></label><label className="block">Start date<input className="mt-1 w-full rounded-lg border p-2" type="date" required value={startDate} onChange={event => setStartDate(event.target.value)} /></label><label className="block">Delivery window<select className="mt-1 w-full rounded-lg border p-2" value={window} onChange={event => setWindow(event.target.value)}>{(selected.rules?.timeWindows || []).map(value => <option key={value}>{value}</option>)}</select></label><fieldset><legend>Delivery days</legend><div className="flex flex-wrap gap-3">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((name, index) => <label key={name}><input type="checkbox" checked={days.includes(index)} disabled={Array.isArray(selected.rules?.deliveryDays) && !selected.rules.deliveryDays.includes(index)} onChange={() => setDays(days.includes(index) ? days.filter(day => day !== index) : [...days, index])} /> {name}</label>)}</div></fieldset><label className="block">Delivery address<input className="mt-1 w-full rounded-lg border p-2" required value={address} onChange={event => setAddress(event.target.value)} /></label><button className="btn-primary" disabled={busy || !days.length}>{busy ? 'Submitting…' : 'Place ChopPass order'}</button></form>}
  </section>;
}
