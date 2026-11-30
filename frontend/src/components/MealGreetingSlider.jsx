import { useEffect, useState } from 'react';
import greetings from '../../../shared/mealGreetings.json';

export default function MealGreetingSlider() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer;
    const update = () => {
      clearInterval(timer);
      if (!motion.matches && !document.hidden) {
        timer = setInterval(() => setIndex(current => (current + 1) % greetings.length), 4000);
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
  }, []);
  return <div className="buyer-welcome">
    <h1 key={index} className="buyer-greeting">{greetings[index].text}</h1>
    <div className="buyer-greeting-dots" aria-hidden="true">
      {greetings.map((greeting, position) => <span key={greeting.language} className={position === index ? 'active' : ''} />)}
    </div>
  </div>;
}
