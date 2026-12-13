import { useEffect, useState } from 'react';

/** The browser's own full screen, where it has one (iPhone Safari doesn't): whether it is on, and a switch. */
export function useFullscreen(): { readonly supported: boolean; readonly on: boolean; readonly toggle: () => void } {
  const [on, setOn] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const changed = (): void => setOn(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', changed);
    return (): void => document.removeEventListener('fullscreenchange', changed);
  }, []);
  const toggle = (): void => {
    // A refusal changes nothing on screen, and the button stays to try again.
    void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch((): void => {});
  };
  return { supported: Boolean(document.fullscreenEnabled), on, toggle };
}
