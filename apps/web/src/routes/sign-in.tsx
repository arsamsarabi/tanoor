import { createFileRoute } from '@tanstack/react-router';
import { SignInPage } from '@/pages';

function SignInRoute(): ReturnType<typeof SignInPage> {
  return <SignInPage error={Route.useSearch().error} />;
}

export const Route = createFileRoute('/sign-in')({
  validateSearch: (s: Record<string, unknown>): { error?: string | undefined } => ({
    error: typeof s.error === 'string' ? s.error : undefined,
  }),
  component: SignInRoute,
});
