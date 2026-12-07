// SmoothUI Content Skeleton (https://smoothui.dev), installed with `shadcn add @smoothui/content-skeleton` and
// adapted for Tanoor: our `muted` token instead of a translucent fill, a one-off CSS fade in place of the looping pulse
// (the guide bans loops; CSS so it shows before the lazy Motion features load), the placeholder hidden from assistive
// tech, and the busy state announced on the container.
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export interface ContentSkeletonProps {
  /** Placeholder blocks laid out like the content that is loading. */
  readonly children: ReactNode;
  readonly className?: string;
  /** What screen readers hear while the content loads; "Loading…" by default. */
  readonly label?: string;
}

/** Stands in for loading content: a busy container with a visually hidden status, and blocks shaped like the content. */
export function ContentSkeleton({ children, className, label }: ContentSkeletonProps): ReactElement {
  const { t } = useTranslation();
  return (
    <div aria-busy="true" className={className}>
      <span role="status" className="sr-only">
        {label ?? t('auth.loading')}
      </span>
      <div
        aria-hidden="true"
        data-slot="content-skeleton"
        className="flex animate-in flex-col gap-6 fade-in-0 duration-300 motion-reduce:animate-none"
      >
        {children}
      </div>
    </div>
  );
}

/** One placeholder block; size and shape it with classes (`h-5 w-1/2`, `rounded-full`). */
export function SkeletonBlock({ className }: { readonly className?: string }): ReactElement {
  return <div className={cn('rounded-lg bg-muted', className)} />;
}
