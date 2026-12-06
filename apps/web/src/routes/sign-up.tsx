import { createFileRoute } from '@tanstack/react-router';
import { useStashedSearchParam } from '@/hooks';
import { SignUpPage } from '@/pages';

function SignUpRoute(): ReturnType<typeof SignUpPage> {
  const { invite } = Route.useSearch();
  const kept = useStashedSearchParam('invite', invite);
  return <SignUpPage invite={kept} />;
}

export const Route = createFileRoute('/sign-up')({
  validateSearch: (s: Record<string, unknown>): { invite?: string | undefined } => ({
    invite: typeof s.invite === 'string' ? s.invite : undefined,
  }),
  component: SignUpRoute,
});
