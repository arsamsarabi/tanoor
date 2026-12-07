import type { Transition } from 'motion/react';

/** The motion tokens from docs/design/guide.md. Pass them as a `transition`, e.g. `<motion.div transition={springSoft}>`. */

/** Lift, press, the dock. */
export const springSoft: Transition = { type: 'spring', stiffness: 260, damping: 24 };

/** Sheets, dialogs, the preview. */
export const springGentle: Transition = { type: 'spring', stiffness: 160, damping: 22 };

/** Fades and photo zoom; the guide allows 200–400 ms. */
export const easeOut: Transition = { ease: [0.22, 1, 0.36, 1], duration: 0.3 };

/** Lists entering: seconds between items, and how many items get a delay at most. */
export const stagger = { each: 0.05, maxItems: 8 } as const;
