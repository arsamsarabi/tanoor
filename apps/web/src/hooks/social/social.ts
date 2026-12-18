// Following cooks and blocking them. The list is yours alone; a cook's page shows your side of it
// (`viewer`). Every change refreshes the list, the page and the library, since a follow decides which
// Followers recipes can be opened.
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

export type Social = Schemas['Social'];

const refresh = (qc: QueryClient): Promise<unknown> =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['social'] }),
    qc.invalidateQueries({ queryKey: ['profiles'] }),
    qc.invalidateQueries({ queryKey: ['recipes'] }),
  ]);

export const useSocial = (enabled: boolean): UseQueryResult<Social, ApiError> =>
  useQuery<Social, ApiError>({
    queryKey: ['social'],
    enabled,
    queryFn: async (): Promise<Social> => unwrap(await api.GET('/social')),
  });

/** Follow (true) or stop following (false) the cook with this page address. */
export function useFollow(handle: string): UseMutationResult<void, ApiError, boolean> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, boolean>({
    mutationFn: async (follow: boolean): Promise<void> => {
      unwrap(
        follow
          ? await api.POST('/social/follows', { body: { handle } })
          : await api.DELETE('/social/follows/{handle}', { params: { path: { handle } } }),
      );
    },
    onSettled: () => refresh(qc),
  });
}

/** Block a cook by the address of their page, or by id from your list of followers. */
export function useBlock(): UseMutationResult<void, ApiError, { handle: string } | { userId: string }> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, { handle: string } | { userId: string }>({
    mutationFn: async (who: { handle: string } | { userId: string }): Promise<void> => {
      unwrap(await api.POST('/social/blocks', { body: who }));
    },
    onSettled: () => refresh(qc),
  });
}

export function useUnblock(): UseMutationResult<void, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: async (id: string): Promise<void> => {
      unwrap(await api.DELETE('/social/blocks/{id}', { params: { path: { id } } }));
    },
    onSettled: () => refresh(qc),
  });
}
