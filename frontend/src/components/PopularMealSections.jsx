import { Eye, ShoppingBag } from 'lucide-react';
import { fcfa } from '../../../shared/orderExperience.js';
import { displayedPopularityCount, mealPopularitySections } from '../../../shared/mealPopularity.js';

function PopularMealRail({ title, items, metric, onOpen }) {
  if (!items.length) return null;
  const total = items.reduce((sum, item) => {
    const value = Number(item[metric]);
    return sum + (Number.isFinite(value) && value > 0 ? value : 0);
  }, 0);
  const label = metric === 'orderCount' ? 'orders' : 'views';

  return (
    <section className="relative mt-7 overflow-hidden rounded-[1.75rem] border border-white/80 bg-gradient-to-br from-[#fbf9fd]/90 via-[#f3eaf8]/80 to-[#e9ddf2]/75 p-4 shadow-xl shadow-purple-950/10 backdrop-blur-xl sm:p-5" aria-label={title}>
      <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-[#a98ac6]/20 blur-2xl" />
      <div className="relative mb-4 flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/65 text-[#4c2367] ring-1 ring-[#5a3475]/15">
              {metric === 'orderCount' ? <ShoppingBag size={17} /> : <Eye size={17} />}
            </span>
            <h2 className="text-lg font-black tracking-tight text-[#362047]">{title}</h2>
          </div>
          <p className="mt-2 text-xs font-semibold text-[#654d74]">{displayedPopularityCount(total)} {label} across these meals</p>
        </div>
        <span className="shrink-0 rounded-full border border-white/80 bg-white/55 px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-[#4c2367]">Top {items.length}</span>
      </div>
      <div className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-3">
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            className="group relative w-[220px] shrink-0 snap-start overflow-hidden rounded-2xl border border-white/90 bg-white/90 text-left shadow-lg shadow-purple-950/10 transition duration-300 ease-out hover:-translate-y-1 hover:shadow-xl hover:shadow-purple-950/20 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none sm:w-[242px]"
            onClick={() => onOpen(item)}
          >
            <span className="relative block h-36 overflow-hidden bg-[#2D0050]">
              <img className="h-full w-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transition-none" src={item.imageUrl || '/chopasap-logo.png'} alt={item.name} />
              <span className="absolute inset-0 bg-gradient-to-t from-[#2D0050]/60 via-[#2D0050]/5 to-transparent" />
              <span className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1.5 text-[10px] font-black text-[#2D0050] shadow-md">
                  <ShoppingBag size={12} /> {displayedPopularityCount(item.orderCount)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1.5 text-[10px] font-black text-[#2D0050] shadow-md">
                  <Eye size={12} /> {displayedPopularityCount(item.viewCount)}
                </span>
              </span>
              <span className="absolute bottom-2.5 left-3 right-3 truncate text-xs font-bold text-white/90">{item.category?.name || 'ChopASAP favorite'}</span>
            </span>
            <span className="flex min-h-[76px] items-center justify-between gap-3 bg-white px-3.5 py-3">
              <span className="min-w-0">
                <span className="block truncate text-sm font-black text-[#2D0050]">{item.name}</span>
                <span className="mt-1 block text-[10px] font-bold uppercase tracking-wide text-stone-400">Freshly made</span>
              </span>
              <span className="shrink-0 rounded-xl bg-[#f4eef9] px-2.5 py-2 text-xs font-black text-[#2D0050]">{fcfa(item.price)}</span>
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
