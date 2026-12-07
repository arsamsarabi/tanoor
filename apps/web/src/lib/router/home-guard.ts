import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { sessionQuery } from '@/hooks';

/**
 * `beforeLoad` for `/`: a signed-in cook goes to their library; a visitor sees the home page. A failed
 * session lookup shows the home page too, which links to sign in.
 */
export async function homeGuard(queryClient: QueryClient): Promise<void> {
  const session = await queryClient.fetchQuery(sessionQuery).catch((): null => null);
  if (session) throw redirect({ to: '/recipes' });
}
