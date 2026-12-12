import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { guardSession } from './guard-session';

/**
 * `beforeLoad` for pages that need an account: a visitor goes to sign in. A failed session lookup
 * does too, rather than showing a page whose every request would fail. The server checks as well.
 */
export async function signedInGuard(queryClient: QueryClient): Promise<void> {
  const session = await guardSession(queryClient);
  if (session === null) throw redirect({ to: '/sign-in' });
}
