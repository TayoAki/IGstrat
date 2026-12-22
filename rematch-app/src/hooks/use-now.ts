import { useEffect, useState } from 'react';

/** The time, once a second (or every `gap` ms) while `ticking`. */
export function useNow(ticking: boolean, gap = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!ticking) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, gap);
    return () => clearInterval(timer);
  }, [ticking, gap]);
  return now;
}
