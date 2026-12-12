import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { sessionQuery } from '@/hooks';

/**
 * `beforeLoad` for pages that need an account: a visitor goes to sign in. A failed session lookup
 * does too, rather than showing a page whose every request would fail. The server checks as well.
 */
export async function signedInGuard(queryClient: QueryClient): Promise<void> {
  // Offline the session can't be checked; the screen itself then says it needs a connection.
  if (!navigator.onLine) return;
  const session = await queryClient.fetchQuery(sessionQuery).catch((): null => null);
  if (!session) throw redirect({ to: '/sign-in' });
}
