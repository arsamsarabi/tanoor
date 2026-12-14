import { createFileRoute } from '@tanstack/react-router';
import { useStashedSearchParam } from '@/hooks';
import { SignUpPage } from '@/pages';

function SignUpRoute(): ReturnType<typeof SignUpPage> {
  const { invite, household } = Route.useSearch();
  const kept = useStashedSearchParam('invite', invite);
  const code = useStashedSearchParam('household', household);
  return <SignUpPage invite={kept} household={code} />;
}

export const Route = createFileRoute('/sign-up')({
  validateSearch: (s: Record<string, unknown>): { invite?: string | undefined; household?: string | undefined } => ({
    invite: typeof s.invite === 'string' ? s.invite : undefined,
    household: typeof s.household === 'string' ? s.household : undefined,
  }),
  component: SignUpRoute,
});
