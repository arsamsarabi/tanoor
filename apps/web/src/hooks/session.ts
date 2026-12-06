import { queryOptions, type UseQueryResult, useQuery } from '@tanstack/react-query';
import { authClient, type Session } from '@/api';

export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: async (): Promise<Session | null> => {
    const { data, error } = await authClient.getSession();
    if (error) throw new Error(error.message ?? 'Could not load the session');
    return data ?? null;
  },
  staleTime: 30_000,
});

export const useSession = (): UseQueryResult<Session | null> => useQuery(sessionQuery);

export const isAdmin = (s: Session | null | undefined): boolean =>
  Boolean(s && 'role' in s.user && s.user.role === 'admin');
