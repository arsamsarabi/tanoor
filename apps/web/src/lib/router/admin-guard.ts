import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { isAdmin } from '@/hooks';
import { guardSession } from './guard-session';

/**
 * `beforeLoad` for admin routes: anyone who isn't the signed-in admin goes home. The server enforces the
 * role as well; this just keeps the page from showing to people who can't use it. A session error also
 * sends them home rather than showing admin screens on a guess.
 */
export async function adminGuard(queryClient: QueryClient): Promise<void> {
  const session = await guardSession(queryClient);
  if (session !== undefined && !isAdmin(session)) throw redirect({ to: '/' });
}
