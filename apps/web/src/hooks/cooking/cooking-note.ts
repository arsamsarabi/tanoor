// The cook's private note on a recipe: server state, kept apart from the recipe's own cache keys.
import type { Schemas } from '@tanoor/api-client';
import { type UseQueryResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';
import { readerId } from '@/hooks/offline/snapshots';
import { offline, readThrough } from '@/services';

export type CookingNote = Schemas['CookingNote'];
const key = (id: string): string[] => ['cooking-note', id];

/** The note from the server; when the network fails, the one in the device's snapshot (read-only then). */
export function useCookingNote(id: string, enabled: boolean): UseQueryResult<CookingNote> {
  const qc = useQueryClient();
  return useQuery({
    queryKey: key(id),
    enabled,
    queryFn: (): Promise<CookingNote> =>
      readThrough({
        online: async (): Promise<CookingNote> =>
          unwrap(await api.GET('/recipes/{id}/cooking-note', { params: { path: { id } } })),
        saved: (note: CookingNote): Promise<void> => offline.setNote(id, note.text),
        signedOut: (): Promise<void> => offline.wipe(),
        snapshot: async (): Promise<CookingNote | null> => {
          const s = await offline.get(await readerId(qc), id);
          return s ? { text: s.note ?? '', dateModified: null } : null;
        },
      }),
  });
}

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useSaveCookingNote(id: string) {
  const qc = useQueryClient();
  return useMutation<CookingNote, ApiError, string>({
    mutationFn: async (text: string): Promise<CookingNote> =>
      unwrap(await api.PUT('/recipes/{id}/cooking-note', { params: { path: { id } }, body: { text } })),
    onSuccess: (note: CookingNote): void => {
      qc.setQueryData(key(id), note);
      void offline.setNote(id, note.text).catch((e: unknown) => console.error('offline note', e));
    },
  });
}
