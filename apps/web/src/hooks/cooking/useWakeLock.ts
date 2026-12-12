import { useEffect, useState } from 'react';

export type WakeLockStatus = 'pending' | 'active' | 'unavailable';

/** Keeps the screen on while mounted, where the Wake Lock API exists. The browser drops it when the tab hides, so it is asked for again on return. */
export function useWakeLock(): WakeLockStatus {
  const [status, setStatus] = useState<WakeLockStatus>('pending');
  useEffect(() => {
    if (!('wakeLock' in navigator)) {
      setStatus('unavailable');
      return;
    }
    let sentinel: WakeLockSentinel | null = null;
    let live = true;
    const request = async (): Promise<void> => {
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (!live) return void lock.release();
        sentinel = lock;
        setStatus('active');
      } catch {
        // Denied (battery saver, or the tab isn't visible): say so quietly; it is not an error.
        if (live) setStatus('unavailable');
      }
    };
    const back = (): void => {
      if (document.visibilityState === 'visible') void request();
    };
    void request();
    document.addEventListener('visibilitychange', back);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', back);
      void sentinel?.release();
    };
  }, []);
  return status;
}
