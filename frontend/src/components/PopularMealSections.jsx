import { Eye, ShoppingBag } from 'lucide-react';
import { fcfa } from '../../../shared/orderExperience.js';

function PopularMealRail({ title, items, metric, onOpen }) {
  const total = items.reduce((sum, item) => sum + Number(item[metric] || 0), 0);
  const label = metric === 'orderCount' ? 'orders' : 'views';

  return (
    <section className="mt-6" aria-label={title}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-[#171B25]">{title}</h2>
          <p className="text-xs font-semibold text-stone-500">{total} {label} across these meals</p>
        </div>
        <span className="text-xs font-bold text-stone-500">Top {items.length}</span>
      </div>
      <div className="flex snap-x gap-3 overflow-x-auto pb-2">
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            className="relative w-40 shrink-0 snap-start overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white text-left shadow-sm sm:w-48"
            onClick={() => onOpen(item)}
          >
            <img className="h-28 w-full object-cover" src={item.imageUrl || '/chopasap-logo.png'} alt={item.name} />
            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[10px] font-black text-[#171B25] shadow-sm">
              <ShoppingBag size={12} /> {Number(item.orderCount || 0)}
            </span>
            <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[10px] font-black text-[#171B25] shadow-sm">
              <Eye size={12} /> {Number(item.viewCount || 0)}
            </span>
            <span className="block p-3">
              <span className="block truncate text-sm font-black text-[#171B25]">{item.name}</span>
              <span className="mt-1 block text-xs font-bold text-[var(--brand)]">{fcfa(item.price)}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function PopularMealSections({ items, onOpen }) {
  const mostOrdered = [...items]
    .sort((a, b) => Number(b.orderCount || 0) - Number(a.orderCount || 0) || Number(b.quantityOrdered || 0) - Number(a.quantityOrdered || 0))
    .slice(0, 6);
  const mostViewed = [...items]
    .sort((a, b) => Number(b.viewCount || 0) - Number(a.viewCount || 0) || Number(b.orderCount || 0) - Number(a.orderCount || 0))
    .slice(0, 6);

  if (!items.length) return null;
  return (
    <>
      <PopularMealRail title="Most ordered meals" items={mostOrdered} metric="orderCount" onOpen={onOpen} />
      <PopularMealRail title="Most viewed meals" items={mostViewed} metric="viewCount" onOpen={onOpen} />
    </>
  );
}
