import { queryOptions, type UseQueryResult, useQuery } from '@tanstack/react-query';
import { authClient, type Session } from '@/api';
import { offline } from '@/services';

export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: async (): Promise<Session | null> => {
    const { data, error } = await authClient.getSession();
    if (error) throw new Error(error.message ?? 'Could not load the session');
    // Another user than this device's wipes the snapshots before anything reads them.
    // A successful answer with no session (expired, revoked, signed out elsewhere) empties the device too.
    await (data ? offline.noteSession(data.user.id) : offline.noteSignedOut()).catch((e: unknown) =>
      console.error('offline session', e),
    );
    return data ?? null;
  },
  staleTime: 30_000,
});

export const useSession = (): UseQueryResult<Session | null> => useQuery(sessionQuery);

export const isAdmin = (s: Session | null | undefined): boolean =>
  Boolean(s && 'role' in s.user && s.user.role === 'admin');
