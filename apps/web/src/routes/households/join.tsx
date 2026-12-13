import { createFileRoute } from '@tanstack/react-router';
import { useStashedSearchParam } from '@/hooks';
import { JoinPage } from '@/pages';

function JoinRoute(): ReturnType<typeof JoinPage> {
  // A one-time secret: kept in state, out of the address bar and history.
  const code = useStashedSearchParam('code', Route.useSearch().code);
  return <JoinPage code={code} />;
}

// No guard: an invitee without an account needs this page to make one.
export const Route = createFileRoute('/households/join')({
  validateSearch: (s: Record<string, unknown>): { code?: string | undefined } => ({
    code: typeof s.code === 'string' ? s.code : undefined,
  }),
  component: JoinRoute,
});
