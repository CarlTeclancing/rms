import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { endpoints } from '../services/api.js';

const blank = { name: '', category: '', description: '', price: '', mealCount: 5, mealsPerDelivery: 1, beneficiaries: 1, durationDays: 7, mealIds: [], timeWindows: '12:00-14:00', kitchenCapacityPerSlot: 20, deliveryCapacityPerSlot: 8, modificationDeadlineHours: 12 };
export default function ChopPassAdmin() {
  const [plans, setPlans] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [meals, setMeals] = useState([]);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [activity, setActivity] = useState([]);
  const [activitySubscription, setActivitySubscription] = useState(null);
  const refresh = async () => {
    try {
      const [p, s, m] = await Promise.all([endpoints.adminChopPassPlans(), endpoints.chopPassSubscribers(), endpoints.publicMenu()]);
      setPlans(p.data); setSubscribers(s.data); setMeals(Array.isArray(m.data) ? m.data : m.data?.items || []);
    } catch (error) { toast.error(error.response?.data?.message || 'Could not load ChopPass'); }
  };
  useEffect(() => { refresh(); }, []);
  const create = async event => {
    event.preventDefault(); setBusy(true);
    try {
      await endpoints.createChopPassPlan({ ...form, price: Number(form.price), mealCount: Number(form.mealCount), mealsPerDelivery: Number(form.mealsPerDelivery), beneficiaries: Number(form.beneficiaries), durationDays: Number(form.durationDays), rules: { timeWindows: form.timeWindows.split(',').map(x => x.trim()).filter(Boolean), deliveryDays: [0, 1, 2, 3, 4, 5, 6], kitchenCapacityPerSlot: Number(form.kitchenCapacityPerSlot), deliveryCapacityPerSlot: Number(form.deliveryCapacityPerSlot), modificationDeadlineHours: Number(form.modificationDeadlineHours) } });
      setForm(blank); toast.success('Draft plan created'); await refresh();
    } catch (error) { toast.error(error.response?.data?.message || 'Could not create plan'); }
    finally { setBusy(false); }
  };
  const changePublication = async plan => {
    try { await (plan.published ? endpoints.archiveChopPassPlan(plan.id) : endpoints.publishChopPassPlan(plan.id)); await refresh(); }
    catch (error) { toast.error(error.response?.data?.message || 'Could not update plan'); }
  };
  const saveDraft = async event => {
    event.preventDefault(); setBusy(true);
    try { const existing = plans.find(plan => plan.id === editingId); await endpoints.updateChopPassPlan(editingId, { ...form, price: Number(form.price), mealCount: Number(form.mealCount), mealsPerDelivery: Number(form.mealsPerDelivery), beneficiaries: Number(form.beneficiaries), durationDays: Number(form.durationDays), rules: { ...existing.rules, timeWindows: form.timeWindows.split(',').map(x => x.trim()).filter(Boolean), kitchenCapacityPerSlot: Number(form.kitchenCapacityPerSlot), deliveryCapacityPerSlot: Number(form.deliveryCapacityPerSlot), modificationDeadlineHours: Number(form.modificationDeadlineHours) } }); setEditingId(null); setForm(blank); await refresh(); toast.success('Plan updated'); }
    catch (error) { toast.error(error.response?.data?.message || 'Could not update plan'); }
    finally { setBusy(false); }
  };
  const generate = async () => {
    try { const { data } = await endpoints.generateChopPassOrders(); toast.success(`${data.orders.length} delivery orders generated`); }
    catch (error) { toast.error(error.response?.data?.message || 'Could not generate orders'); }
  };
  const showActivity = async row => {
    try { setActivity((await endpoints.chopPassActivity(row.id)).data); setActivitySubscription(row.id); }
    catch (error) { toast.error(error.response?.data?.message || 'Could not load activity'); }
  };
  return <div className="space-y-6 p-4 sm:p-6"><header><h1 className="text-2xl font-bold">ChopPass</h1><p className="text-sm text-stone-600">Manage meal plans and scheduled fulfillment.</p></header><section className="rounded-2xl bg-white p-5"><h2 className="text-lg font-bold">{editingId ? "Edit draft" : "Create plan draft"}</h2><form onSubmit={editingId ? saveDraft : create} className="mt-4 grid gap-3 sm:grid-cols-2"><input required className="rounded-lg border p-2" placeholder="Plan name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /><input required className="rounded-lg border p-2" placeholder="Category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /><input className="rounded-lg border p-2 sm:col-span-2" placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /><input required type="number" min="1" className="rounded-lg border p-2" placeholder="Price FCFA" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /><input required type="number" min="1" className="rounded-lg border p-2" placeholder="Meals" value={form.mealCount} onChange={e => setForm({ ...form, mealCount: e.target.value })} /><input required type="number" min="1" className="rounded-lg border p-2" placeholder="Meals per delivery" value={form.mealsPerDelivery} onChange={e => setForm({ ...form, mealsPerDelivery: e.target.value })} /><input required type="number" min="1" className="rounded-lg border p-2" placeholder="Beneficiaries" value={form.beneficiaries} onChange={e => setForm({ ...form, beneficiaries: e.target.value })} /><input required type="number" min="1" className="rounded-lg border p-2" placeholder="Kitchen meals per slot" value={form.kitchenCapacityPerSlot} onChange={e => setForm({ ...form, kitchenCapacityPerSlot: e.target.value })} /><input required type="number" min="1" className="rounded-lg border p-2" placeholder="Delivery packages per slot" value={form.deliveryCapacityPerSlot} onChange={e => setForm({ ...form, deliveryCapacityPerSlot: e.target.value })} /><input required type="number" min="0" className="rounded-lg border p-2" placeholder="Change deadline hours" value={form.modificationDeadlineHours} onChange={e => setForm({ ...form, modificationDeadlineHours: e.target.value })} /><input required type="number" min="1" className="rounded-lg border p-2" placeholder="Duration days" value={form.durationDays} onChange={e => setForm({ ...form, durationDays: e.target.value })} /><input required className="rounded-lg border p-2" placeholder="Delivery windows, comma separated" value={form.timeWindows} onChange={e => setForm({ ...form, timeWindows: e.target.value })} /><fieldset className="sm:col-span-2"><legend className="font-semibold">Eligible meals</legend><div className="mt-2 grid max-h-40 gap-2 overflow-auto sm:grid-cols-3">{meals.map(meal => <label key={meal.id} className="text-sm"><input type="checkbox" checked={form.mealIds.includes(meal.id)} onChange={() => setForm({ ...form, mealIds: form.mealIds.includes(meal.id) ? form.mealIds.filter(id => id !== meal.id) : [...form.mealIds, meal.id] })} /> {meal.name}</label>)}</div></fieldset><button disabled={busy || !form.mealIds.length} className="btn-primary sm:col-span-2">{busy ? 'Saving…' : editingId ? 'Save draft' : 'Create draft'}</button></form></section><section className="rounded-2xl bg-white p-5"><h2 className="text-lg font-bold">Plans</h2>{plans.map(plan => <div key={plan.id} className="flex items-center justify-between gap-3 border-b py-3"><div><strong>{plan.name}</strong><p className="text-sm text-stone-600">{plan.category} · {Number(plan.price).toLocaleString()} FCFA · {plan.mealCount} meals · {plan.published ? 'Published' : 'Draft or archived'}</p></div><div className="flex flex-wrap gap-2">{!plan.published && plan.state !== 'ARCHIVED' && <button className="rounded-lg border px-3 py-2 text-sm" onClick={() => { setEditingId(plan.id); setForm({ name: plan.name, category: plan.category, description: plan.description || '', price: String(plan.price), mealCount: plan.mealCount, mealsPerDelivery: plan.mealsPerDelivery, beneficiaries: plan.beneficiaries, durationDays: plan.durationDays, kitchenCapacityPerSlot: plan.rules?.kitchenCapacityPerSlot || 20, deliveryCapacityPerSlot: plan.rules?.deliveryCapacityPerSlot || 8, modificationDeadlineHours: plan.rules?.modificationDeadlineHours ?? 12, mealIds: plan.meals.map(m => m.menuItemId), timeWindows: (plan.rules?.timeWindows || []).join(',') }); }}>Edit</button>}<button className="rounded-lg border px-3 py-2 text-sm" onClick={() => changePublication(plan)}>{plan.published ? 'Archive' : 'Publish'}</button>{plan.published && <button className="rounded-lg border px-3 py-2 text-sm" onClick={async () => { await endpoints.suspendChopPassPlan(plan.id); await refresh(); }}>Suspend</button>}</div></div>)}</section><section className="rounded-2xl bg-white p-5"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Subscribers</h2><button className="rounded-lg border px-3 py-2 text-sm" onClick={generate}>Generate due orders</button></div>{subscribers.map(row => <div key={row.id} className="border-b py-3 text-sm"><strong>{row.customer.name}</strong> · {row.plan.name} · {row.status} · {row.delivered}/{row.allocated} delivered <button className="ml-2 underline" onClick={() => showActivity(row)}>Activity</button></div>)}</section>{activitySubscription && <section className="rounded-2xl bg-white p-5"><h2 className="font-bold">Subscription activity</h2>{activity.map(entry => <div key={entry.id} className="border-b py-2 text-sm">{new Date(entry.createdAt).toLocaleString()} · {entry.action} · {entry.actorCustomer?.name || entry.actorUser?.name || "System"}</div>)}</section>}</div>;
}
