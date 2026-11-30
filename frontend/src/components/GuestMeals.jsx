import { useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { fcfa } from '../../../shared/orderExperience.js';

function MealImage({ item }) {
  const [failed, setFailed] = useState(false);
  return <img src={!failed && item.imageUrl ? item.imageUrl : '/chopasap-logo.png'} alt={item.name} onError={() => setFailed(true)} loading="lazy" />;
}

export default function GuestMeals({ items, query, onQuery, onLogin }) {
  const [selected, setSelected] = useState(null);
  const detailHeading = useRef(null);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    detailHeading.current?.focus();
  }, [selected]);
  const matches = items.filter(item => `${item.name} ${item.category?.name || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  if (selected) return <section className="guest-meal-detail">
    <button className="guest-back" onClick={() => setSelected(null)}><ChevronLeft size={18} />Back to meals</button>
    <MealImage key={selected.id} item={selected} />
    <p>{selected.category?.name || 'Meal'}</p>
    <h2 ref={detailHeading} tabIndex={-1}>{selected.name}</h2>
    <strong className="guest-price">{fcfa(selected.price)}</strong>
    <p>{selected.description || 'A description has not been provided for this meal.'}</p>
    {Array.isArray(selected.variations) && selected.variations.some(variation => variation?.name) && <div className="guest-variations"><h3>Meal options</h3>{selected.variations.filter(variation => variation?.name).map((variation, index) => <div key={`${variation.name}-${index}`}><span>{variation.name}</span><strong>{fcfa(variation.price ?? selected.price)}</strong></div>)}</div>}
    <p>{selected.isAvailable === false ? 'Currently unavailable. Check availability again before ordering.' : 'Sign in to choose your options and place an order.'}</p>
    <button className="buyer-button primary" onClick={onLogin}>Log in to place order</button>
  </section>;
  return <>
    <p>Explore our menu. Open a meal to see its details.</p>
    <label className="buyer-field">Search meals<input type="search" value={query} onChange={event => onQuery(event.target.value)} /></label>
    <div className="guest-meal-grid">{matches.map(item => <button className="guest-meal-card" key={item.id} onClick={() => setSelected(item)} aria-label={`View ${item.name}`}>
      <MealImage item={item} /><span className="guest-meal-copy"><strong>{item.name}</strong><span>{item.category?.name}</span><strong className="guest-price">{fcfa(item.price)}</strong>{item.isAvailable === false && <span>Currently unavailable</span>}</span>
    </button>)}</div>
    {!matches.length && <p role="status">No meals found. Try another search or check back soon.</p>}
  </>;
}
