// SmoothUI Content Skeleton (https://smoothui.dev), installed with `shadcn add @smoothui/content-skeleton` and
// adapted for Tanoor: our `muted` token instead of a translucent fill, a one-off fade in place of the looping pulse
// (the guide bans loops), the placeholder hidden from assistive tech, and the busy state announced on the container.
import { m } from 'motion/react';
import type { ReactElement, ReactNode } from 'react';
import { easeOut } from '@/lib/motion';
import { cn } from '@/lib/utils';

export interface ContentSkeletonProps {
  /** Placeholder blocks laid out like the content that is loading. */
  readonly children: ReactNode;
  readonly className?: string;
  /** What screen readers hear while the content loads. */
  readonly label: string;
}

/** Stands in for loading content: a busy container with a visually hidden status, and blocks shaped like the content. */
export function ContentSkeleton({ children, className, label }: ContentSkeletonProps): ReactElement {
  return (
    <div aria-busy="true" className={className}>
      <span role="status" className="sr-only">
        {label}
      </span>
      <m.div
        aria-hidden="true"
        data-slot="content-skeleton"
        className="flex flex-col gap-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={easeOut}
      >
        {children}
      </m.div>
    </div>
  );
}

/** One placeholder block; size and shape it with classes (`h-5 w-1/2`, `rounded-full`). */
export function SkeletonBlock({ className }: { readonly className?: string }): ReactElement {
  return <div className={cn('rounded-lg bg-muted', className)} />;
}
