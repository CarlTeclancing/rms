const countValue = (value) => {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? count : 0;
};

export const displayedPopularityCount = (value) => Math.max(10, Math.round(countValue(value) * 10));

export const mealPopularitySections = (items) => {
  const orderedLimit = Math.min(6, Math.ceil(items.length / 2));
  const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || '')) || String(a.id || '').localeCompare(String(b.id || ''));
  const mostOrdered = [...items]
    .sort((a, b) => countValue(b.orderCount) - countValue(a.orderCount)
      || countValue(b.quantityOrdered) - countValue(a.quantityOrdered)
      || byName(a, b))
    .slice(0, orderedLimit);
  const orderedIds = new Set(mostOrdered.map((item) => item.id));
  const mostViewed = [...items]
    .filter((item) => !orderedIds.has(item.id))
    .sort((a, b) => countValue(b.viewCount) - countValue(a.viewCount)
      || countValue(b.orderCount) - countValue(a.orderCount)
      || byName(a, b))
    .slice(0, 6);

  return { mostOrdered, mostViewed };
};
