import { createFileRoute } from '@tanstack/react-router';
import { VerifyEmailPage } from '@/pages';

function VerifyEmailRoute(): ReturnType<typeof VerifyEmailPage> {
  const { error } = Route.useSearch();
  return <VerifyEmailPage error={error} />;
}

export const Route = createFileRoute('/verify-email')({
  validateSearch: (s: Record<string, unknown>): { error?: string | undefined } => ({
    error: typeof s.error === 'string' ? s.error : undefined,
  }),
  component: VerifyEmailRoute,
});
