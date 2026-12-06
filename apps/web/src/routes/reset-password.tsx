import { createFileRoute } from '@tanstack/react-router';
import { useStashedSearchParam } from '@/hooks';
import { ResetPasswordPage } from '@/pages';

interface RecoverySearch {
  token?: string | undefined;
  error?: string | undefined;
}

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

function ResetPasswordRoute(): ReturnType<typeof ResetPasswordPage> {
  const { token, error } = Route.useSearch();
  const kept = useStashedSearchParam('token', token);
  return <ResetPasswordPage token={kept} error={error} />;
}

export const Route = createFileRoute('/reset-password')({
  validateSearch: (s: Record<string, unknown>): RecoverySearch => ({ token: str(s.token), error: str(s.error) }),
  component: ResetPasswordRoute,
});
