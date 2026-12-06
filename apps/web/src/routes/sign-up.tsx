import { createFileRoute } from '@tanstack/react-router';
import { SignUpPage } from '@/pages';

function SignUpRoute(): ReturnType<typeof SignUpPage> {
  const { invite } = Route.useSearch();
  return <SignUpPage invite={invite} />;
}

export const Route = createFileRoute('/sign-up')({
  validateSearch: (s: Record<string, unknown>): { invite?: string | undefined } => ({
    invite: typeof s.invite === 'string' ? s.invite : undefined,
  }),
  component: SignUpRoute,
});
