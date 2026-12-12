import { useEffect, useState } from 'react';

/**
 * The clock, as epoch ms. It re-reads `Date.now()` every second while `active`, and at once when the tab comes
 * back (visibility, page show, focus). The ticks only trigger renders: what a timer shows comes from timestamps.
 */
export function useNow(active: boolean): number {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const read = (): void => setNow(Date.now());
    const wake = (): void => {
      if (document.visibilityState === 'visible') read();
    };
    read();
    const id = active ? setInterval(read, 1000) : undefined;
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', read);
    window.addEventListener('focus', read);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', read);
      window.removeEventListener('focus', read);
    };
  }, [active]);
  return now;
}
