// The cook's private note on a recipe: server state, kept apart from the recipe's own cache keys.
import type { Schemas } from '@tanoor/api-client';
import { type UseQueryResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type CookingNote = Schemas['CookingNote'];
const key = (id: string): string[] => ['cooking-note', id];

export const useCookingNote = (id: string, enabled: boolean): UseQueryResult<CookingNote> =>
  useQuery({
    queryKey: key(id),
    enabled,
    queryFn: async (): Promise<CookingNote> =>
      unwrap(await api.GET('/recipes/{id}/cooking-note', { params: { path: { id } } })),
  });

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useSaveCookingNote(id: string) {
  const qc = useQueryClient();
  return useMutation<CookingNote, ApiError, string>({
    mutationFn: async (text: string): Promise<CookingNote> =>
      unwrap(await api.PUT('/recipes/{id}/cooking-note', { params: { path: { id } }, body: { text } })),
    onSuccess: (note: CookingNote): void => {
      qc.setQueryData(key(id), note);
    },
  });
}
