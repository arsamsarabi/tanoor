// Shopping list server state. Ticking is shown at once and put back if the server refuses.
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

export type ShoppingList = Schemas['ShoppingList'];
export type ShoppingListSummary = Schemas['ShoppingListSummary'];
export type ShoppingItem = Schemas['ShoppingItem'];
export type ShoppingItemInput = Schemas['ShoppingItemInput'];
export type ShoppingItemPatch = Schemas['ShoppingItemPatch'];
export type ShoppingFromPlan = Schemas['ShoppingFromPlan'];
export type ShoppingFromPlanInput = Schemas['ShoppingFromPlanInput'];

const ALL = ['shopping-lists', 'all'] as const;
const one = (id: string): readonly string[] => ['shopping-lists', 'one', id];

/** Every list, not just the changed one: what is in a pantry decides the marks on all the others. */
const refresh = (qc: QueryClient): Promise<unknown> => qc.invalidateQueries({ queryKey: ['shopping-lists'] });

const editItems = (qc: QueryClient, id: string, change: (items: ShoppingItem[]) => ShoppingItem[]): void => {
  qc.setQueryData<ShoppingList>(one(id), (list) =>
    list ? { ...list, itemListElement: change(list.itemListElement) } : list,
  );
};

/** Your lists, A to Z, with how much is left to buy on each. */
export const useShoppingLists = (): UseQueryResult<ShoppingListSummary[], ApiError> =>
  useQuery({
    queryKey: ALL,
    queryFn: async (): Promise<ShoppingListSummary[]> => unwrap(await api.GET('/shopping-lists')),
  });

/** One list with its items; a list that isn't yours is an ApiError 404. */
export const useShoppingList = (id: string): UseQueryResult<ShoppingList, ApiError> =>
  useQuery({
    queryKey: one(id),
    queryFn: async (): Promise<ShoppingList> =>
      unwrap(await api.GET('/shopping-lists/{id}', { params: { path: { id } } })),
  });

/**
 * The id of your pantry, asked for (and made) only when the lists hold none. Outside the lists' query key, so
 * refetching them never repeats the write.
 */
export const useEnsurePantry = (missing: boolean): UseQueryResult<string, ApiError> =>
  useQuery({
    queryKey: ['pantry'],
    enabled: missing,
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: async (): Promise<string> => unwrap(await api.PUT('/pantry')).id,
  });

export function useCreateShoppingList(): UseMutationResult<ShoppingList, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<ShoppingList, ApiError, string>({
    mutationFn: async (name: string): Promise<ShoppingList> =>
      unwrap(await api.POST('/shopping-lists', { body: { name } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ALL }),
  });
}

/** A new list from the meals planned between two days, with what was left off it. */
export function useShoppingFromPlan(): UseMutationResult<ShoppingFromPlan, ApiError, ShoppingFromPlanInput> {
  const qc = useQueryClient();
  return useMutation<ShoppingFromPlan, ApiError, ShoppingFromPlanInput>({
    mutationFn: async (body: ShoppingFromPlanInput): Promise<ShoppingFromPlan> =>
      unwrap(await api.POST('/shopping-lists/from-plan', { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ALL }),
  });
}

export function useRenameShoppingList(id: string): UseMutationResult<ShoppingList, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<ShoppingList, ApiError, string>({
    mutationFn: async (name: string): Promise<ShoppingList> =>
      unwrap(await api.PATCH('/shopping-lists/{id}', { params: { path: { id } }, body: { name } })),
    onSuccess: () => refresh(qc),
  });
}

export function useDeleteShoppingList(id: string): UseMutationResult<void, ApiError, void> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: async (): Promise<void> => {
      unwrap(await api.DELETE('/shopping-lists/{id}', { params: { path: { id } } }));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ALL }),
  });
}

export function useAddShoppingItem(id: string): UseMutationResult<ShoppingItem, ApiError, ShoppingItemInput> {
  const qc = useQueryClient();
  return useMutation<ShoppingItem, ApiError, ShoppingItemInput>({
    mutationFn: async (body: ShoppingItemInput): Promise<ShoppingItem> =>
      unwrap(await api.POST('/shopping-lists/{id}/items', { params: { path: { id } }, body })),
    onSuccess: (item: ShoppingItem) => {
      // A pantry answers with the item it already had, so replace rather than append.
      editItems(qc, id, (items) =>
        items.some((i) => i.id === item.id) ? items.map((i) => (i.id === item.id ? item : i)) : [...items, item],
      );
      return refresh(qc);
    },
  });
}

type ItemChange = { readonly itemId: string; readonly patch: ShoppingItemPatch };

export function useChangeShoppingItem(id: string): UseMutationResult<ShoppingItem, ApiError, ItemChange> {
  const qc = useQueryClient();
  return useMutation<ShoppingItem, ApiError, ItemChange>({
    mutationFn: async ({ itemId, patch }: ItemChange): Promise<ShoppingItem> =>
      unwrap(await api.PATCH('/shopping-lists/{id}/items/{itemId}', { params: { path: { id, itemId } }, body: patch })),
    onSuccess: () => refresh(qc),
  });
}

type Tick = { readonly itemId: string; readonly checked: boolean };

export function useTickShoppingItem(id: string): UseMutationResult<void, ApiError, Tick> {
  const qc = useQueryClient();
  const mutationKey = ['shopping-tick', id];
  const show = ({ itemId, checked }: Tick): void =>
    editItems(qc, id, (items) => items.map((i) => (i.id === itemId ? { ...i, checked } : i)));
  return useMutation<void, ApiError, Tick>({
    mutationKey,
    // One at a time, in the order tapped: two quick taps must not land the other way round.
    scope: { id: `shopping-tick-${id}` },
    mutationFn: async ({ itemId, checked }: Tick): Promise<void> => {
      unwrap(
        await api.PATCH('/shopping-lists/{id}/items/{itemId}', {
          params: { path: { id, itemId } },
          body: { checked },
        }),
      );
    },
    onMutate: async (tick: Tick): Promise<void> => {
      await qc.cancelQueries({ queryKey: one(id) });
      show(tick);
    },
    onError: (_error: ApiError, { itemId, checked }: Tick) => show({ itemId, checked: !checked }),
    // Refetch once, after the last of a quick run of ticks, so an earlier answer can't untick a later one.
    onSettled: () => (qc.isMutating({ mutationKey }) === 1 ? refresh(qc) : undefined),
  });
}

export function useRemoveShoppingItem(id: string): UseMutationResult<void, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: async (itemId: string): Promise<void> => {
      unwrap(await api.DELETE('/shopping-lists/{id}/items/{itemId}', { params: { path: { id, itemId } } }));
    },
    onSuccess: (_data: unknown, itemId: string) => {
      editItems(qc, id, (items) => items.filter((i) => i.id !== itemId));
      return refresh(qc);
    },
  });
}

export type ExpiringPantry = Schemas['Expiring'];
export type PantryReminders = Schemas['PantryReminders'];

/** Pantry items (yours and shared with you) past their date or within your reminder lead time, by your own date. */
export const useExpiringPantry = (today: string, enabled = true): UseQueryResult<ExpiringPantry, ApiError> =>
  useQuery({
    // Under the lists' key, so every pantry change refreshes it.
    queryKey: ['shopping-lists', 'expiring', today],
    enabled,
    queryFn: async (): Promise<ExpiringPantry> =>
      unwrap(await api.GET('/pantry/expiring', { params: { query: { today } } })),
  });

const REMINDERS = ['me', 'pantry-reminders'] as const;

export const usePantryReminders = (): UseQueryResult<PantryReminders, ApiError> =>
  useQuery({
    queryKey: REMINDERS,
    queryFn: async (): Promise<PantryReminders> => unwrap(await api.GET('/me/pantry-reminders')),
  });

export function useSavePantryReminders(): UseMutationResult<PantryReminders, ApiError, PantryReminders> {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: 'pantry-reminders' },
    mutationFn: async (body: PantryReminders): Promise<PantryReminders> =>
      unwrap(await api.PUT('/me/pantry-reminders', { body })),
    onSuccess: (saved: PantryReminders) => {
      qc.setQueryData(REMINDERS, saved);
      // The list's reach follows the lead time.
      void qc.invalidateQueries({ queryKey: ['shopping-lists', 'expiring'] });
    },
  });
}
