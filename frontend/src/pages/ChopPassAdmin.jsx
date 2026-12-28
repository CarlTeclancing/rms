import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { endpoints } from '../services/api.js';

const blank = { name: '', category: '', description: '', price: '', mealCount: 5, mealsPerDelivery: 1, beneficiaries: 1, durationDays: 7, mealIds: [], timeWindows: '12:00-14:00', kitchenCapacityPerSlot: 20, deliveryCapacityPerSlot: 8, modificationDeadlineHours: 12 };
const numberFields = [
  ['price', 'Price (FCFA)', 1], ['mealCount', 'Total meals in plan', 1],
  ['mealsPerDelivery', 'Meals per delivery', 1], ['beneficiaries', 'Recipients allowed', 1],
  ['durationDays', 'Plan duration (days)', 1], ['kitchenCapacityPerSlot', 'Kitchen meals per 30-minute slot', 1],
  ['deliveryCapacityPerSlot', 'Delivery packages per 30-minute slot', 1],
  ['modificationDeadlineHours', 'Hours before delivery to stop changes', 0]
];

export default function ChopPassAdmin() {
  const [plans, setPlans] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [meals, setMeals] = useState([]);
  const [form, setForm] = useState(blank);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState([]);
  const [activitySubscription, setActivitySubscription] = useState(null);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const refresh = async () => {
    try {
      const [p, s, m] = await Promise.all([endpoints.adminChopPassPlans(), endpoints.chopPassSubscribers(), endpoints.publicMenu()]);
      setPlans(p.data); setSubscribers(s.data); setMeals(Array.isArray(m.data) ? m.data : m.data?.items || []);
    } catch (error) { toast.error(error.response?.data?.message || 'Could not load ChopPass'); }
  };
  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    if (!formOpen) return undefined;
    const onKeyDown = event => { if (event.key === 'Escape' && !busy) setFormOpen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [formOpen, busy]);

  const openCreate = () => { setEditingId(null); setForm({ ...blank, mealIds: [] }); setFormOpen(true); };
  const openEdit = plan => {
    setEditingId(plan.id);
    setForm({ name: plan.name, category: plan.category, description: plan.description || '', price: String(plan.price), mealCount: plan.mealCount, mealsPerDelivery: plan.mealsPerDelivery, beneficiaries: plan.beneficiaries, durationDays: plan.durationDays, kitchenCapacityPerSlot: plan.rules?.kitchenCapacityPerSlot || 20, deliveryCapacityPerSlot: plan.rules?.deliveryCapacityPerSlot || 8, modificationDeadlineHours: plan.rules?.modificationDeadlineHours ?? 12, mealIds: plan.meals.map(meal => meal.menuItemId), timeWindows: (plan.rules?.timeWindows || []).join(',') });
    setFormOpen(true);
  };
  const save = async event => {
    event.preventDefault(); setBusy(true);
    const existing = plans.find(plan => plan.id === editingId);
    const payload = { ...form, price: Number(form.price), mealCount: Number(form.mealCount), mealsPerDelivery: Number(form.mealsPerDelivery), beneficiaries: Number(form.beneficiaries), durationDays: Number(form.durationDays), rules: { ...(existing?.rules || {}), timeWindows: form.timeWindows.split(',').map(value => value.trim()).filter(Boolean), deliveryDays: existing?.rules?.deliveryDays || [0, 1, 2, 3, 4, 5, 6], kitchenCapacityPerSlot: Number(form.kitchenCapacityPerSlot), deliveryCapacityPerSlot: Number(form.deliveryCapacityPerSlot), modificationDeadlineHours: Number(form.modificationDeadlineHours) } };
    try {
      if (editingId) await endpoints.updateChopPassPlan(editingId, payload);
      else await endpoints.createChopPassPlan(payload);
      toast.success(editingId ? 'Plan updated' : 'Draft plan created');
      setFormOpen(false); setEditingId(null); await refresh();
    } catch (error) { toast.error(error.response?.data?.message || 'Could not save plan'); }
    finally { setBusy(false); }
  };
  const changePublication = async plan => {
    try { await (plan.published ? endpoints.archiveChopPassPlan(plan.id) : endpoints.publishChopPassPlan(plan.id)); await refresh(); }
    catch (error) { toast.error(error.response?.data?.message || 'Could not update plan'); }
  };
  const generate = async () => {
    try { const { data } = await endpoints.generateChopPassOrders(); toast.success(`${data.orders.length} delivery orders generated`); }
    catch (error) { toast.error(error.response?.data?.message || 'Could not generate orders'); }
  };
  const showActivity = async row => {
    try { setActivity((await endpoints.chopPassActivity(row.id)).data); setActivitySubscription(row.id); }
    catch (error) { toast.error(error.response?.data?.message || 'Could not load activity'); }
  };

  return <div className="space-y-6 p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">ChopPass</h1><p className="text-sm text-stone-600">Manage meal plans and scheduled fulfillment.</p></div><button className="btn-primary" onClick={openCreate}>Create plan</button></header>
    <section className="rounded-2xl bg-white p-5"><h2 className="text-lg font-bold">Plans</h2>{plans.map(plan => <div key={plan.id} className="flex items-center justify-between gap-3 border-b py-3"><div><strong>{plan.name}</strong><p className="text-sm text-stone-600">{plan.category} · {Number(plan.price).toLocaleString()} FCFA · {plan.mealCount} meals · {plan.state}</p></div><div className="flex flex-wrap gap-2">{!plan.published && plan.state !== 'ARCHIVED' && <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => openEdit(plan)}>Edit</button>}<button className="rounded-lg border px-3 py-2 text-sm" onClick={() => changePublication(plan)}>{plan.published ? 'Archive' : 'Publish'}</button>{plan.published && <button className="rounded-lg border px-3 py-2 text-sm" onClick={async () => { await endpoints.suspendChopPassPlan(plan.id); await refresh(); }}>Suspend</button>}</div></div>)}</section>
    <section className="rounded-2xl bg-white p-5"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Subscribers</h2><button className="rounded-lg border px-3 py-2 text-sm" onClick={generate}>Generate due orders</button></div>{subscribers.map(row => <div key={row.id} className="border-b py-3 text-sm"><strong>{row.customer.name}</strong> · {row.plan.name} · {row.status} · {row.delivered}/{row.allocated} delivered <button className="ml-2 underline" onClick={() => showActivity(row)}>Activity</button></div>)}</section>
    {activitySubscription && <section className="rounded-2xl bg-white p-5"><h2 className="font-bold">Subscription activity</h2>{activity.map(entry => <div key={entry.id} className="border-b py-2 text-sm">{new Date(entry.createdAt).toLocaleString()} · {entry.action} · {entry.actorCustomer?.name || entry.actorUser?.name || 'System'}</div>)}</section>}
    {formOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-3" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setFormOpen(false); }}><section role="dialog" aria-modal="true" aria-labelledby="choppass-form-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-7"><div className="flex items-start justify-between gap-3"><div><h2 id="choppass-form-title" className="text-xl font-bold">{editingId ? 'Edit draft plan' : 'Create plan draft'}</h2><p className="text-sm text-stone-600">Set the meal allowance, delivery rules and eligible food products.</p></div><button type="button" aria-label="Close plan form" className="rounded-lg border px-3 py-1" onClick={() => setFormOpen(false)}>×</button></div><form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-2">
      {['name', 'category'].map(key => <label key={key} className="block text-sm font-semibold text-stone-700">{key === 'name' ? 'Plan name' : 'Category'}<input required className="mt-1 w-full rounded-lg border p-2 font-normal" value={form[key]} onChange={event => set(key, event.target.value)} /></label>)}
      <label className="block text-sm font-semibold text-stone-700 sm:col-span-2">Description<textarea className="mt-1 w-full rounded-lg border p-2 font-normal" rows="2" value={form.description} onChange={event => set('description', event.target.value)} /></label>
      {numberFields.map(([key, label, min]) => <label key={key} className="block text-sm font-semibold text-stone-700">{label}<input required type="number" min={min} className="mt-1 w-full rounded-lg border p-2 font-normal" value={form[key]} onChange={event => set(key, event.target.value)} /></label>)}
      <label className="block text-sm font-semibold text-stone-700 sm:col-span-2">Delivery windows (HH:MM-HH:MM, separated by commas)<input required className="mt-1 w-full rounded-lg border p-2 font-normal" value={form.timeWindows} onChange={event => set('timeWindows', event.target.value)} /><span className="mt-1 block text-xs font-normal text-stone-500">Example: 12:00-14:00, 17:00-19:00</span></label>
      <fieldset className="sm:col-span-2"><legend className="text-sm font-semibold text-stone-700">Eligible food meals</legend><div className="mt-2 grid max-h-44 gap-2 overflow-auto rounded-lg border p-3 sm:grid-cols-3">{meals.map(meal => <label key={meal.id} className="text-sm"><input type="checkbox" checked={form.mealIds.includes(meal.id)} onChange={() => set('mealIds', form.mealIds.includes(meal.id) ? form.mealIds.filter(id => id !== meal.id) : [...form.mealIds, meal.id])} /> {meal.name}</label>)}</div></fieldset>
      <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="rounded-lg border px-4 py-2" onClick={() => setFormOpen(false)}>Cancel</button><button disabled={busy || !form.mealIds.length} className="btn-primary">{busy ? 'Saving…' : editingId ? 'Save draft' : 'Create draft'}</button></div>
    </form></section></div>}
  </div>;
}
