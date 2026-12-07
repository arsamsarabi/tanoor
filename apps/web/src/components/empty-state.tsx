import type { ReactElement, ReactNode } from 'react';

/** An empty list: one sentence saying what goes here, and the one action that fills it (left out when it's already on screen). */
export function EmptyState({
  message,
  action,
}: {
  readonly message: string;
  readonly action?: ReactNode;
}): ReactElement {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl bg-muted px-6 py-12 text-center">
      <p className="text-body">{message}</p>
      {action}
    </div>
  );
}
