// SmoothUI Animated List (https://smoothui.dev), installed with `shadcn add @smoothui/animated-list` and adapted for
// Tanoor: only its staggered entrance is kept, as a list item for our own <ul>/<ol>. Dropped: the notification feed
// (timer, receding opacity and scale, max-visible cut-off, reversed order, aria-live) and its SmoothButton dependency,
// since a recipe shows every line at full contrast. `m.li` with the guide's stagger tokens instead of `motion.li`.
import { m, useReducedMotion } from 'motion/react';
import type { ReactElement, ReactNode } from 'react';
import { easeOut, stagger } from '@/lib/motion';

export interface AnimatedListItemProps {
  /** Position in the whole list (across groups), so the stagger runs once from the top. */
  readonly index: number;
  readonly className?: string;
  readonly children: ReactNode;
}

/** An `li` that fades and rises in, staggered by `index`; past `stagger.maxItems`, or with Reduce Motion, it just appears. */
export function AnimatedListItem({ index, className, children }: AnimatedListItemProps): ReactElement {
  const reduce = useReducedMotion();
  const animated = !reduce && index < stagger.maxItems;
  return (
    <m.li
      initial={animated ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...easeOut, delay: index * stagger.each }}
      className={className}
    >
      {children}
    </m.li>
  );
}
