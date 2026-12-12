import { type ReactElement, useSyncExternalStore } from 'react';

// A polite live region for results nothing on screen announces on its own (a heart toggled, a label created).
let message = '';
let flip = false;
const listeners = new Set<() => void>();

/** Says `text` to screen readers. The same text twice in a row is still announced (a hidden mark alternates). */
export function announce(text: string): void {
  flip = !flip;
  message = flip ? text : `${text}​`;
  for (const l of listeners) l();
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Mount once, in the root. */
export function LiveRegion(): ReactElement {
  const text = useSyncExternalStore(subscribe, () => message);
  return (
    <div aria-live="polite" className="sr-only" data-testid="live-region">
      {text}
    </div>
  );
}
