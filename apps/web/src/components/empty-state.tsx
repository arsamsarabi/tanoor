import type { ReactElement, ReactNode } from 'react';

/**
 * An empty list: what goes here, and the one action that fills it (left out when it's already on screen). First
 * use adds a `title`, a sentence on why it's worth it and, where there is one, decorative `art`; a search or
 * filter that matched nothing stays a sentence and its way out.
 */
export function EmptyState({
  title,
  message,
  action,
  art,
}: {
  readonly title?: string;
  readonly message: string;
  readonly action?: ReactNode;
  readonly art?: ReactNode;
}): ReactElement {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl bg-muted px-6 py-12 text-center">
      {art}
      {title ? <h2 className="text-balance font-heading text-section">{title}</h2> : null}
      <p className="max-w-prose text-pretty text-body">{message}</p>
      {action}
    </div>
  );
}
