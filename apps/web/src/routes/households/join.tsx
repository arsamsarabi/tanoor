import { createFileRoute } from '@tanstack/react-router';
import { JoinPage } from '@/pages';

function JoinRoute(): ReturnType<typeof JoinPage> {
  return <JoinPage code={Route.useSearch().code} />;
}

// No guard: an invitee without an account needs this page to make one.
export const Route = createFileRoute('/households/join')({
  validateSearch: (s: Record<string, unknown>): { code?: string | undefined } => ({
    code: typeof s.code === 'string' ? s.code : undefined,
  }),
  component: JoinRoute,
});
