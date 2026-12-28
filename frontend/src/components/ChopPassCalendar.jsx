import { useState } from 'react';

const dayMs = 86400000;
const localDay = value => new Date(+new Date(value) + 3600000).toISOString().slice(0, 10);

export default function ChopPassCalendar({ deliveries, language, renderDelivery }) {
  const [view, setView] = useState('week');
  const [offset, setOffset] = useState(0);
  const today = localDay(Date.now());
  const current = new Date(`${today}T00:00:00Z`);
  let first;
  let count;
  if (view === 'week') {
    first = new Date(+current - ((current.getUTCDay() + 6) % 7) * dayMs + offset * 7 * dayMs);
    count = 7;
  } else {
    first = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, 1));
    count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  }
  const cells = Array.from({ length: count }, (_, index) => new Date(+first + index * dayMs).toISOString().slice(0, 10));
  const weekdays = language === 'fr' ? ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return <div className="mt-4">
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <button type="button" className="rounded border px-3 py-1" onClick={() => { setView('week'); setOffset(0); }}>{language === 'fr' ? 'Semaine' : 'Week'}</button>
      <button type="button" className="rounded border px-3 py-1" onClick={() => { setView('month'); setOffset(0); }}>{language === 'fr' ? 'Mois' : 'Month'}</button>
      <button type="button" className="rounded border px-3 py-1" aria-label="Previous period" onClick={() => setOffset(offset - 1)}>‹</button>
      <strong>{first.toLocaleDateString(language === 'fr' ? 'fr-CM' : 'en-CM', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</strong>
      <button type="button" className="rounded border px-3 py-1" aria-label="Next period" onClick={() => setOffset(offset + 1)}>›</button>
    </div>
    <div className="grid grid-cols-7 gap-1">{weekdays.map(day => <div key={day} className="text-center text-xs font-bold text-stone-500">{day}</div>)}
      {view === 'month' && Array.from({ length: (first.getUTCDay() + 6) % 7 }, (_, index) => <div key={`blank-${index}`} />)}
      {cells.map(date => <div key={date} className="min-h-20 rounded-lg border p-1 text-xs sm:min-h-28 sm:p-2"><strong>{Number(date.slice(-2))}</strong>{deliveries.filter(delivery => localDay(delivery.scheduledAt) === date).map(delivery => <div key={delivery.id} className="mt-1">{renderDelivery(delivery)}</div>)}</div>)}
    </div>
  </div>;
}
