import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { instanceQuery, sessionQuery } from '@/hooks';

/**
 * `beforeLoad` for `/` (Explore): a signed-in cook passes. A visitor passes only when the instance shows Explore
 * to signed-out people; otherwise they go to sign in. A failed session lookup counts as signed out, and a failed
 * instance lookup as "not shared". The server is the real gate (it answers 401); this just spares the round trip.
 */
export async function exploreGuard(queryClient: QueryClient): Promise<void> {
  const session = await queryClient.fetchQuery(sessionQuery).catch((): null => null);
  if (session) return;
  const instance = await queryClient.fetchQuery(instanceQuery).catch((): null => null);
  if (!instance?.exploreSignedOut) throw redirect({ to: '/sign-in' });
}
