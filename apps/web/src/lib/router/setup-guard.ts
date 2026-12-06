import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { instanceQuery, isAdmin, sessionQuery } from '@/hooks';
import { setupRedirect } from '@/services/setup-redirect';

/**
 * Root `beforeLoad`: sends visitors to or from /setup. Reads the queries with `fetchQuery`, which
 * serves fresh cache and refetches a stale or invalidated entry (`ensureQueryData` would not, and
 * right after onboarding the guard must see the new state). On a load error it doesn't redirect:
 * the page then shows its own error state with a retry.
 */
export async function setupGuard(queryClient: QueryClient, path: string): Promise<void> {
  const loaded = await Promise.all([queryClient.fetchQuery(instanceQuery), queryClient.fetchQuery(sessionQuery)]).catch(
    (): null => null,
  );
  if (!loaded) return;
  const [instance, session] = loaded;
  const to = setupRedirect({ path, instance, isAdmin: isAdmin(session) });
  if (to) throw redirect({ to });
}
