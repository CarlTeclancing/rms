const isDrinkCategory = (category) => String(category.kind || '').trim().toUpperCase() === 'DRINK'
  || /\b(drinks?|beverages?|juices?|alcohol|beer|wine|coffee|tea|soda|water)\b/i.test(category.name || '');

const categoryPriority = (category) => {
  if (isDrinkCategory(category)) return 2;
  if (/^western$/i.test(category.name)) return 0;
  return 1;
};

// Western first, other food categories next, drinks last (including legacy FOOD-tagged drinks).
export const groupMealsByCategory = (items) => {
  const groups = new Map();
  items.forEach((item) => {
    const name = item.category?.name?.trim() || 'Kitchen';
    if (!groups.has(name)) groups.set(name, { ...item.category, name, items: [] });
    groups.get(name).items.push(item);
  });
  return [...groups.values()].sort((a, b) => categoryPriority(a) - categoryPriority(b));
};
