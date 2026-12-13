import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { onboardingQuery, sessionQuery } from '@/hooks';

/**
 * `beforeLoad` for the landing pages only (`/` and the library), so deep links are left alone: a signed-in
 * cook who has neither finished nor skipped the welcome goes to it. Offline or any failed read lets them through.
 */
export async function welcomeGuard(queryClient: QueryClient): Promise<void> {
  const session = await queryClient.fetchQuery(sessionQuery).catch((): null => null);
  if (!session) return;
  const state = await queryClient.fetchQuery(onboardingQuery(session.user.id)).catch((): null => null);
  if (state?.done === false) throw redirect({ to: '/welcome' });
}
