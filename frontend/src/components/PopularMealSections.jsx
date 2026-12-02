import { Eye, ShoppingBag } from 'lucide-react';
import { fcfa } from '../../../shared/orderExperience.js';
import { displayedPopularityCount, mealPopularitySections } from '../../../shared/mealPopularity.js';

const fallbackImage = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80';

function PopularMealRail({ title, items, metric, onOpen }) {
  if (!items.length) return null;
  const total = items.reduce((sum, item) => {
    const value = Number(item[metric]);
    return sum + (Number.isFinite(value) && value > 0 ? value : 0);
  }, 0);
  const label = metric === 'orderCount' ? 'orders' : 'views';

  return (
    <section className="relative left-1/2 mt-[18px] w-screen -translate-x-1/2 overflow-hidden rounded-none border border-white/90 bg-[rgba(243,236,249,0.82)] p-[14px] backdrop-blur-xl md:left-auto md:w-full md:translate-x-0" aria-label={title}>
      <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-[#a98ac6]/20 blur-2xl" />
      <div className="relative mb-2 flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-[38px] w-[38px] place-items-center rounded-[13px] bg-white/70 text-[#2D0050] ring-1 ring-[rgba(89,52,117,0.12)]">
              {metric === 'orderCount' ? <ShoppingBag size={17} /> : <Eye size={17} />}
            </span>
            <h2 className="text-base font-black tracking-tight text-[#2D0050]">{title}</h2>
          </div>
          <p className="mt-0.5 text-[10px] font-semibold text-[rgba(45,0,80,0.65)]">{displayedPopularityCount(total)} {label} across these meals</p>
        </div>
        <span className="shrink-0 rounded-full border border-white/90 bg-white/70 px-3 py-1.5 text-[9px] font-bold uppercase tracking-wide text-[#2D0050]">Top {items.length}</span>
      </div>
      <div className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth py-2 pr-4">
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            className="group relative w-[190px] shrink-0 snap-start overflow-hidden rounded-2xl border border-[#eee6f4] bg-white text-left transition duration-300 ease-out hover:-translate-y-1 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none"
            onClick={() => onOpen(item)}
          >
            <span className="relative block h-[124px] overflow-hidden bg-[#2D0050]">
              <img className="h-full w-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transition-none" src={item.imageUrl || fallbackImage} alt={item.name} />
              <span className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1.5 text-[10px] font-black text-[#2D0050] shadow-md">
                  <ShoppingBag size={12} /> {displayedPopularityCount(item.orderCount)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1.5 text-[10px] font-black text-[#2D0050] shadow-md">
                  <Eye size={12} /> {displayedPopularityCount(item.viewCount)}
                </span>
              </span>
              <span className="absolute bottom-2 left-2 max-w-[80%] truncate rounded-[10px] bg-[rgba(45,0,80,0.88)] px-2 py-1 text-[9px] font-bold text-white">{item.category?.name || 'ChopASAP favorite'}</span>
            </span>
            <span className="flex min-h-[68px] items-center justify-between gap-2 bg-white px-2.5 py-[9px]">
              <span className="min-w-0">
                <span className="block truncate text-xs font-black text-[#2D0050]">{item.name}</span>
                <span className="mt-[3px] block text-[9px] font-bold uppercase tracking-wide text-[#8a7b95]">Freshly made</span>
              </span>
              <span className="shrink-0 rounded-[10px] bg-[#f4eef9] px-2 py-[7px] text-[10px] font-black text-[#2D0050]">{fcfa(item.price)}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function PopularMealSections({ items, onOpen }) {
  const { mostOrdered, mostViewed } = mealPopularitySections(items);
  if (!items.length) return null;
  return (
    <>
      <PopularMealRail title="Most ordered meals" items={mostOrdered} metric="orderCount" onOpen={onOpen} />
      <PopularMealRail title="Most viewed meals" items={mostViewed} metric="viewCount" onOpen={onOpen} />
    </>
  );
}
