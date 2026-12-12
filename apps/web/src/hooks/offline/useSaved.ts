// What is saved on this device, as TanStack queries over services/offline, so every view stays in step.
import {
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { readerId } from '@/hooks/offline/snapshots';
import { offline, type Snapshot } from '@/services';

const KEY = ['offline'] as const;

/** Every snapshot of the current user, most recently opened first. */
export function useSavedRecipes(): UseQueryResult<Snapshot[]> {
  const qc = useQueryClient();
  return useQuery({
    queryKey: [...KEY, 'list'],
    queryFn: async (): Promise<Snapshot[]> => offline.list(await readerId(qc)),
  });
}

/** This recipe's snapshot, or null. */
export function useSnapshot(recipeId: string): UseQueryResult<Snapshot | null> {
  const qc = useQueryClient();
  return useQuery({
    queryKey: [...KEY, 'one', recipeId],
    queryFn: async (): Promise<Snapshot | null> => offline.get(await readerId(qc), recipeId),
  });
}

function useChange<V>(run: (v: V) => Promise<void>): UseMutationResult<void, Error, V> {
  const qc = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: (): Promise<void> => qc.invalidateQueries({ queryKey: KEY }) });
}

export const useSetPinned = (recipeId: string): UseMutationResult<void, Error, boolean> =>
  useChange((pinned: boolean) => offline.setPinned(recipeId, pinned));
export const useRemoveSaved = (): UseMutationResult<void, Error, string> =>
  useChange((id: string) => offline.remove(id));
export const useRemoveAllSaved = (): UseMutationResult<void, Error, void> => useChange(() => offline.removeAll());

/** Roughly how much this origin stores (all of Tanoor's caches), or null when the browser won't say. */
export const useStorageUsage = (): UseQueryResult<number | null> =>
  useQuery({
    queryKey: [...KEY, 'storage'],
    queryFn: async (): Promise<number | null> => (await navigator.storage?.estimate?.())?.usage ?? null,
  });
