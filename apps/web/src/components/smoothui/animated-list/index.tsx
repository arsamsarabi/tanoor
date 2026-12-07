// SmoothUI Animated List (https://smoothui.dev), installed with `shadcn add @smoothui/animated-list` and adapted for
// Tanoor: only its staggered entrance is kept, as a list item for our own <ul>/<ol>. Dropped: the notification feed
// (timer, receding opacity and scale, max-visible cut-off, reversed order, aria-live) and its SmoothButton dependency,
// since a recipe shows every line at full contrast. The entrance is CSS (tw-animate), not Motion, so lines never wait
// on Motion's lazily loaded features; `fill-mode-backwards` holds each item hidden only for its own delay.
import type { ReactElement, ReactNode } from 'react';
import { stagger } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface AnimatedListItemProps {
  /** Position in the whole list (across groups), so the stagger runs once from the top. */
  readonly index: number;
  /** False for a live view, such as the editor's preview, whose lines shouldn't enter again. */
  readonly animate?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

/** An `li` that fades and rises in, staggered by `index`; past `stagger.maxItems`, or with Reduce Motion, it just appears. */
export function AnimatedListItem({ index, animate = true, className, children }: AnimatedListItemProps): ReactElement {
  const animated = animate && index < stagger.maxItems;
  return (
    <li
      className={cn(
        animated &&
          'animate-in fade-in-0 slide-in-from-bottom-2 duration-300 ease-[cubic-bezier(.22,1,.36,1)] fill-mode-backwards motion-reduce:animate-none',
        className,
      )}
      style={animated ? { animationDelay: `${Math.round(index * stagger.each * 1000)}ms` } : undefined}
    >
      {children}
    </li>
  );
}
