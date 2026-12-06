// Daily rotation stays stable while browsing; rankings use recorded orders only.
export const homeCategoryPresentation = (items, day = new Date().toISOString().slice(0, 10)) => {
  const available = items.filter(item => item.isAvailable !== false);
  const score = item => {
    let hash = [...`${day}:${item.id}`].reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619), 2166136261);
    hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
    return (hash ^ (hash >>> 16)) >>> 0;
  };
  const pick = [...available].sort((a, b) => score(a) - score(b))[0];
  const ordered = available.filter(item => Number(item.orderCount) > 0).sort((a, b) => Number(b.orderCount) - Number(a.orderCount));
  const ranks = new Map(ordered.map(item => [item.id, 1 + ordered.filter(other => Number(other.orderCount) > Number(item.orderCount)).length]));
  return items.map(item => ({
    item,
    highlighted: item.id === pick?.id,
    badge: item.isAvailable === false ? '' : ranks.get(item.id) <= 3 ? `#${ranks.get(item.id)} most ordered in category` : item.id === pick?.id ? "Today's pick" : '',
  }));
};
