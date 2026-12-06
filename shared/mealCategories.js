const isDrinkCategory = (category) => category.kind
  ? category.kind.toUpperCase() === 'DRINK'
  : /\b(drinks?|beverages?|juice|alcohol|beer|wine|coffee|tea|soda|water)\b/i.test(category.name || '');

// Keep the existing order within food and drink categories, with drinks last.
export const groupMealsByCategory = (items) => {
  const groups = new Map();
  items.forEach((item) => {
    const name = item.category?.name?.trim() || 'Kitchen';
    if (!groups.has(name)) groups.set(name, { ...item.category, name, items: [] });
    groups.get(name).items.push(item);
  });
  return [...groups.values()].sort((a, b) => Number(isDrinkCategory(a)) - Number(isDrinkCategory(b)));
};
