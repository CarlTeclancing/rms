import { useState } from 'react';

export const emptyMealFilters = { categories: [], minPrice: '', maxPrice: '' };

export default function BuyerFilters({ categories, value, onApply, onClear }) {
  const [draft, setDraft] = useState(value);
  const invalidRange = draft.minPrice !== '' && draft.maxPrice !== '' && Number(draft.minPrice) > Number(draft.maxPrice);
  return <form id="buyer-filter-panel" className="buyer-filter-panel" onSubmit={event => { event.preventDefault(); if (!invalidRange) onApply(draft); }}>
    <fieldset>
      <legend>Category</legend>
      <p>Select one or more categories.</p>
      <div className="buyer-filter-categories">{categories.map(name => <label key={name}>
        <input type="checkbox" checked={draft.categories.includes(name)} onChange={event => setDraft(current => ({ ...current, categories: event.target.checked ? [...current.categories, name] : current.categories.filter(category => category !== name) }))} />{name}
      </label>)}</div>
    </fieldset>
    <fieldset>
      <legend>Price range</legend>
      <p>Enter the minimum and maximum price in FCFA.</p>
      <div className="buyer-filter-prices">
        <label>Minimum price<input type="number" min="0" step="any" inputMode="decimal" value={draft.minPrice} onChange={event => setDraft(current => ({ ...current, minPrice: event.target.value }))} /></label>
        <label>Maximum price<input type="number" min="0" step="any" inputMode="decimal" value={draft.maxPrice} onChange={event => setDraft(current => ({ ...current, maxPrice: event.target.value }))} /></label>
      </div>
      {invalidRange && <p role="alert">Maximum price must be at least the minimum price.</p>}
    </fieldset>
    <div className="buyer-filter-actions">
      <button type="button" onClick={() => { setDraft(emptyMealFilters); onClear(); }}>Clear all</button>
      <button type="submit" disabled={invalidRange}>Apply filters</button>
    </div>
  </form>;
}
