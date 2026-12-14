// Calendar connections server state.
import type { Schemas } from '@tanoor/api-client';
import {
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type CalendarConnections = Schemas['CalendarConnections'];

const KEY = ['calendar-connections'] as const;
const refresh = (qc: QueryClient): Promise<unknown> => qc.invalidateQueries({ queryKey: KEY });

/** The zone this browser is in, recorded with the first connection. */
export const browserTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export const useCalendarConnections = (): UseQueryResult<CalendarConnections, ApiError> =>
  useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<CalendarConnections> => unwrap(await api.GET('/calendar-connections')),
  });

export function useSetCalendarTimeZone(): UseMutationResult<void, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: async (timeZone: string): Promise<void> => {
      unwrap(await api.PUT('/calendar-connections/time-zone', { body: { timeZone } }));
    },
    onSettled: () => refresh(qc),
  });
}

// The secrets are returned to the caller and never put in the query cache.
export function useCreateAppPassword(): UseMutationResult<string, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<string, ApiError, string>({
    mutationFn: async (name: string): Promise<string> =>
      unwrap(await api.POST('/calendar-connections/app-passwords', { body: { name, timeZone: browserTimeZone() } }))
        .password,
    // No retry and no cache of the secret beyond the page.
    gcTime: 0,
    onSuccess: () => refresh(qc),
  });
}

export function useRevokeAppPassword(): UseMutationResult<void, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: async (id: string): Promise<void> => {
      unwrap(await api.DELETE('/calendar-connections/app-passwords/{id}', { params: { path: { id } } }));
    },
    onSettled: () => refresh(qc),
  });
}

export function useCreateFeedLink(): UseMutationResult<string, ApiError, void> {
  const qc = useQueryClient();
  return useMutation<string, ApiError, void>({
    mutationFn: async (): Promise<string> =>
      unwrap(await api.POST('/calendar-connections/feed', { body: { timeZone: browserTimeZone() } })).url,
    gcTime: 0,
    onSuccess: () => refresh(qc),
  });
}

export function useRemoveFeedLink(): UseMutationResult<void, ApiError, void> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: async (): Promise<void> => {
      unwrap(await api.DELETE('/calendar-connections/feed'));
    },
    onSettled: () => refresh(qc),
  });
}
