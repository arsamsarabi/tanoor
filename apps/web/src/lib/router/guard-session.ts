import type { QueryClient } from '@tanstack/react-query';
import type { Session } from '@/api';
import { sessionQuery } from '@/hooks';
import { isNetworkFailure, offline } from '@/services';

/**
 * The session for a guard: null when there is none or it can't be read. `undefined` when the network failed on a
 * device that belongs to a known user: the guard lets the page through then, and the page says it needs a connection.
 */
export async function guardSession(queryClient: QueryClient): Promise<Session | null | undefined> {
  return queryClient
    .fetchQuery(sessionQuery)
    .catch(
      async (e: unknown): Promise<null | undefined> =>
        isNetworkFailure(e) && (await offline.deviceUserId().catch((): null => null)) ? undefined : null,
    );
}
