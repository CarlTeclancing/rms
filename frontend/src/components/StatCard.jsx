import clsx from 'clsx';

export function StatCard({ title, value, icon: Icon, tone = 'brand', detail }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    blue: 'bg-lavender text-brand-purple',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700'
  };

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-muted">{title}</p>
          <p className="mt-2 text-2xl font-black tracking-normal text-brand-purple">{value}</p>
          {detail ? <p className="mt-1 text-xs font-semibold text-stone-500">{detail}</p> : null}
        </div>
        <div className={clsx('grid h-12 w-12 shrink-0 place-items-center rounded-xl', tones[tone])}>
          <Icon size={21} />
        </div>
      </div>
    </div>
  );
}
