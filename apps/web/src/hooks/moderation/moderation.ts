// Reports (any signed-in cook) and the admin's moderation queue and usage meters.
import type { Schemas } from '@tanoor/api-client';
import {
  type QueryClient,
  queryOptions,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type ModerationItem = Schemas['ModerationItem'];
export type Usage = Schemas['Usage'];
export type ReportInput = Schemas['ReportRecipe'];
export type ReportReason = ReportInput['reason'];

export const moderationQuery = queryOptions({
  queryKey: ['admin', 'moderation'],
  queryFn: async (): Promise<ModerationItem[]> => unwrap(await api.GET('/admin/moderation')),
});
export const useModerationQueue = (): UseQueryResult<ModerationItem[]> => useQuery(moderationQuery);

export const usageQuery = queryOptions({
  queryKey: ['admin', 'usage'],
  queryFn: async (): Promise<Usage> => unwrap(await api.GET('/admin/usage')),
  staleTime: 60_000,
});
export const useUsage = (enabled = true): UseQueryResult<Usage> => useQuery({ ...usageQuery, enabled });

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useReportRecipe(id: string) {
  return useMutation<void, ApiError, ReportInput>({
    mutationFn: async (body: ReportInput): Promise<void> => {
      unwrap(await api.POST('/recipes/{id}/report', { params: { path: { id } }, body }));
    },
  });
}

/** Every recipe list may change when an admin hides or removes one. */
const refresh = (qc: QueryClient, id: string): Promise<unknown> =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['admin', 'moderation'] }),
    qc.invalidateQueries({ queryKey: ['recipes'] }),
    qc.invalidateQueries({ queryKey: ['explore'] }),
    qc.removeQueries({ queryKey: ['recipes', id] }),
  ]);

type Action = { id: string } & { kind: 'hide' | 'unhide' | 'dismiss' | 'remove' };

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useModerate() {
  const qc = useQueryClient();
  return useMutation<void, ApiError, Action>({
    mutationFn: async ({ id, kind }: Action): Promise<void> => {
      const params = { params: { path: { id } } };
      if (kind === 'dismiss') unwrap(await api.POST('/admin/recipes/{id}/dismiss', params));
      else if (kind === 'remove') unwrap(await api.DELETE('/admin/recipes/{id}', params));
      else unwrap(await api.PUT('/admin/recipes/{id}/hidden', { ...params, body: { hidden: kind === 'hide' } }));
    },
    onSuccess: (_: unknown, { id }: Action) => refresh(qc, id),
  });
}
