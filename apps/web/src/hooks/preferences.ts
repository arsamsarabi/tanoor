import type { Schemas } from '@tanoor/api-client';
import { queryOptions, type UseQueryResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type Preferences = Schemas['Preferences'];

export const preferencesQuery = queryOptions({
  queryKey: ['me', 'preferences'],
  queryFn: async (): Promise<Preferences> => unwrap(await api.GET('/me/preferences')),
});
export const usePreferences = (): UseQueryResult<Preferences> => useQuery(preferencesQuery);

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useSavePreferences() {
  const qc = useQueryClient();
  return useMutation<Preferences, ApiError, Preferences>({
    mutationFn: async (body: Preferences): Promise<Preferences> => unwrap(await api.PUT('/me/preferences', { body })),
    onSuccess: (prefs: Preferences) => qc.setQueryData(preferencesQuery.queryKey, prefs),
  });
}
