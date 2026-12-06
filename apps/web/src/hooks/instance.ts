import type { Schemas } from '@tanoor/api-client';
import {
  type QueryClient,
  queryOptions,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '@/api';

export type PublicInstance = Schemas['PublicInstance'];
export type InstanceSettings = Schemas['InstanceSettings'];

export const instanceQuery = queryOptions({
  queryKey: ['instance'],
  queryFn: async (): Promise<PublicInstance> => {
    const { data, error } = await api.GET('/instance');
    if (error || !data) throw new Error('Could not load the instance');
    return data;
  },
  staleTime: 60_000,
});

export const useInstance = (): UseQueryResult<PublicInstance> => useQuery(instanceQuery);

export const instanceSettingsQuery = queryOptions({
  queryKey: ['admin', 'instance'],
  queryFn: async (): Promise<InstanceSettings> => {
    const { data, error } = await api.GET('/admin/instance');
    if (error || !data) throw new Error(error?.error ?? 'Could not load the settings');
    return data;
  },
});

export const useInstanceSettings = (): UseQueryResult<InstanceSettings> => useQuery(instanceSettingsQuery);

/** After any settings change, refresh both the admin and the public view. */
const refresh = (qc: QueryClient): Promise<unknown> =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['instance'] }),
    qc.invalidateQueries({ queryKey: ['admin', 'instance'] }),
  ]);

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useUpdateInstanceSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Schemas['InstanceSettingsPatch']): Promise<InstanceSettings> => {
      const { data, error } = await api.PATCH('/admin/instance', { body: patch });
      if (error || !data) throw new Error(error?.error ?? 'Could not save');
      return data;
    },
    onSuccess: () => refresh(qc),
  });
}

/** The server answers 409 when onboarding already ran (for instance in another tab). */
export class AlreadyOnboardedError extends Error {
  constructor() {
    super('This Tanoor is already set up');
    this.name = 'AlreadyOnboardedError';
  }
}

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useOnboard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Schemas['Onboard']): Promise<InstanceSettings> => {
      const { data, error, response } = await api.POST('/admin/instance/onboard', { body });
      if (response.status === 409) throw new AlreadyOnboardedError();
      if (error || !data) throw new Error(error?.error ?? 'Could not save');
      return data;
    },
    onSuccess: () => refresh(qc),
    // Refresh either way, so the route guard sees the instance as onboarded.
    onError: (err: Error) => (err instanceof AlreadyOnboardedError ? refresh(qc) : undefined),
  });
}
