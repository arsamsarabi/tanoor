import type { ReactElement, ReactNode } from 'react';
import { type PublicInstance, useInstance } from '@/hooks';
import { AuthCardFallback } from './auth-card';

/** Renders its children once the public instance has loaded; until then a skeleton, or the error with a retry. */
export function InstanceGate({
  title,
  children,
}: {
  readonly title: string;
  readonly children: (instance: PublicInstance) => ReactNode;
}): ReactElement {
  const { data, isError, refetch } = useInstance();
  if (data) return <>{children(data)}</>;
  return <AuthCardFallback title={title} error={isError} onRetry={() => void refetch()} />;
}
