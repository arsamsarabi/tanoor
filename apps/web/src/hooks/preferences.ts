import type { Schemas } from '@tanoor/api-client';
import type { Measurement } from '@tanoor/core/instance';
import { queryOptions, type UseQueryResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';
import { effectiveMeasurement } from '@/services';
import { useInstance } from './instance';
import { useSession } from './session';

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
    // One at a time, in order: two quick changes must not land the older one last.
    scope: { id: 'preferences' },
    mutationFn: async (body: Preferences): Promise<Preferences> => unwrap(await api.PUT('/me/preferences', { body })),
    onSuccess: (prefs: Preferences) => qc.setQueryData(preferencesQuery.queryKey, prefs),
  });
}

/**
 * The unit system to show amounts in: your own choice, else the instance default (signed-out visitors get the
 * default). Amounts show as written until both are known, so a figure never flips from one system to another.
 */
export function useMeasurement(): Measurement {
  const signedIn = Boolean(useSession().data);
  const prefs = useQuery({ ...preferencesQuery, enabled: signedIn });
  const instance = useInstance();
  if (!instance.data || (signedIn && prefs.isPending)) return 'as_authored';
  return effectiveMeasurement(prefs.data?.measurement, instance.data.defaultMeasurement);
}
