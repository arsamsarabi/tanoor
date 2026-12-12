import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { isAdmin, sessionQuery } from '@/hooks';

/**
 * `beforeLoad` for admin routes: anyone who isn't the signed-in admin goes home. The server enforces the
 * role as well; this just keeps the page from showing to people who can't use it. A session error also
 * sends them home rather than showing admin screens on a guess.
 */
export async function adminGuard(queryClient: QueryClient): Promise<void> {
  // Offline the session can't be checked; the screen itself then says it needs a connection.
  if (!navigator.onLine) return;
  const session = await queryClient.fetchQuery(sessionQuery).catch((): null => null);
  if (!isAdmin(session)) throw redirect({ to: '/' });
}
