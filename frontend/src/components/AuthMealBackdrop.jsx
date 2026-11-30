import { useEffect, useMemo, useState } from 'react';

export default function AuthMealBackdrop({ items, compact = false }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState([]);
  const photos = useMemo(() => [...new Set(items.map(item => item.imageUrl).filter(url => typeof url === 'string' && url.trim()))].filter(url => !failed.includes(url)).slice(0, 8), [items, failed]);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer;
    const update = () => {
      clearInterval(timer);
      if (photos.length > 1 && !motion.matches && !document.hidden) {
        timer = setInterval(() => setIndex(current => (current + 1) % photos.length), 4500);
      }
    };
    update();
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      motion.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [photos.length]);
  const photo = photos[index % photos.length];
  return <div className={`auth-meal-backdrop${compact ? ' compact' : ''}`}>
    {photo && <img key={photo} className="auth-meal-photo" src={photo} alt="" aria-hidden="true" onError={() => setFailed(current => [...current, photo])} />}
    <div className="auth-meal-wash" aria-hidden="true" />
    <img className="auth-meal-logo" src="/chopasap-logo.png" alt="ChopASAP" />
  </div>;
}
