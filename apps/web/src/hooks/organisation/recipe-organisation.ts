// What a cook has filed one recipe under (category, tags, collections, favourite), and the changes to it.
// Every change refreshes the lists that show it (see refreshOrganisation).
import type { Schemas } from '@tanoor/api-client';
import {
  type InfiniteData,
  type Query,
  type QueryClient,
  type QueryKey,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useRef } from 'react';
import { type ApiError, api, unwrap } from '@/api';
import type { RecipePage } from '@/hooks/recipes';
import type { RecipeFilters } from '@/schemas';
import { cleanFilters, toApiQuery } from '@/services/recipe-search';
import { organisationKey, refreshOrganisation } from './organisation';

export type RecipeOrganisation = Schemas['Organisation'];
export type LabelsInput = Schemas['LabelsInput'];

/** The viewer's category, tags, collections and favourite for one recipe. Category and tags are the owner's only. */
export const useRecipeOrganisation = (id: string): UseQueryResult<RecipeOrganisation, ApiError> =>
  useQuery({
    queryKey: organisationKey('recipe', id),
    queryFn: async (): Promise<RecipeOrganisation> =>
      unwrap(await api.GET('/recipes/{id}/organisation', { params: { path: { id } } })),
  });

/** Owner only: `mutate({ categoryId, tagIds })` replaces the recipe's category and tags. */
export function useSetRecipeLabels(id: string): UseMutationResult<RecipeOrganisation, ApiError, LabelsInput> {
  const qc = useQueryClient();
  return useMutation<RecipeOrganisation, ApiError, LabelsInput>({
    mutationFn: async (body: LabelsInput): Promise<RecipeOrganisation> =>
      unwrap(await api.PUT('/recipes/{id}/labels', { params: { path: { id } }, body })),
    onSuccess: () => refreshOrganisation(qc),
  });
}

export interface LabelEditor {
  /** Sets the category (or none), keeping the tags as they are right now. */
  readonly setCategory: (categoryId: string | null) => Promise<unknown>;
  /** Adds or removes one tag, keeping everything else as it is right now. */
  readonly setTag: (tagId: string, on: boolean) => Promise<unknown>;
  readonly isError: boolean;
}

/**
 * Edits the owner's labels one change at a time. Each change starts from the filing as it stands when its turn
 * comes (after the earlier change has saved and the cache has refreshed), never from what the screen showed when
 * it was clicked, so two quick changes can't overwrite each other.
 */
export function useLabelEditor(id: string): LabelEditor {
  const qc = useQueryClient();
  const save = useSetRecipeLabels(id);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const change = (edit: (current: LabelsInput) => LabelsInput): Promise<unknown> => {
    const run = queue.current.then(() => {
      const org = qc.getQueryData<RecipeOrganisation>(organisationKey('recipe', id));
      const current: LabelsInput = {
        categoryId: org?.category?.id ?? null,
        tagIds: (org?.tags ?? []).map((t) => t.id),
      };
      return save.mutateAsync(edit(current));
    });
    queue.current = run.catch((): void => undefined);
    return run;
  };
  return {
    setCategory: (categoryId: string | null): Promise<unknown> => change((c: LabelsInput) => ({ ...c, categoryId })),
    setTag: (tagId: string, on: boolean): Promise<unknown> =>
      change((c: LabelsInput) => ({
        ...c,
        tagIds: on ? [...new Set([...c.tagIds, tagId])] : c.tagIds.filter((i: string) => i !== tagId),
      })),
    isError: save.isError,
  };
}

type FavouriteCall = { id: string; favourite: boolean };
type Snapshot = [QueryKey, unknown][];

/** Sets `isFavourite` (and the count, where there is one) on one recipe in every cached page of recipes. */
function patchFavourite(qc: QueryClient, { id, favourite }: FavouriteCall): Snapshot {
  const patch = (
    data: InfiniteData<{ items: { id: string; isFavourite: boolean; favouriteCount?: number }[] }> | undefined,
  ): typeof data =>
    data && {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        items: page.items.map((r) =>
          r.id === id
            ? {
                ...r,
                isFavourite: favourite,
                ...(r.favouriteCount === undefined
                  ? {}
                  : { favouriteCount: Math.max(0, r.favouriteCount + (favourite ? 1 : -1)) }),
              }
            : r,
        ),
      })),
    };
  const before: Snapshot = [];
  for (const root of ['recipes', 'explore']) {
    for (const [key, data] of qc.getQueriesData({ queryKey: [root] })) {
      if (key[1] === 'library' || key[1] === 'collection' || root === 'explore') {
        before.push([key, data]);
        qc.setQueryData(key, patch(data as never));
      }
    }
  }
  const orgKey = organisationKey('recipe', id);
  before.push([orgKey, qc.getQueryData(orgKey)]);
  qc.setQueryData<RecipeOrganisation>(orgKey, (o) => o && { ...o, isFavourite: favourite });
  return before;
}

/**
 * `mutate({ id, favourite })` hearts (true) or un-hearts (false) any recipe the viewer can read; the id travels with
 * the call so one hook serves a whole grid. The heart flips at once in every cached list and rolls back on failure;
 * afterwards only what depends on it is refetched (the recipe's own filing, Explore's counts, favourites-only lists).
 */
export function useToggleFavourite(): UseMutationResult<void, ApiError, FavouriteCall, Snapshot> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, FavouriteCall, Snapshot>({
    mutationFn: async ({ id, favourite }: FavouriteCall): Promise<void> => {
      const params = { params: { path: { id } } };
      unwrap(
        favourite
          ? await api.PUT('/recipes/{id}/favourite', params)
          : await api.DELETE('/recipes/{id}/favourite', params),
      );
    },
    onMutate: async (call: FavouriteCall): Promise<Snapshot> => {
      await Promise.all([qc.cancelQueries({ queryKey: ['recipes'] }), qc.cancelQueries({ queryKey: ['explore'] })]);
      return patchFavourite(qc, call);
    },
    onError: (_e: ApiError, _call: FavouriteCall, before: Snapshot | undefined): void => {
      for (const [key, data] of before ?? []) qc.setQueryData(key, data);
    },
    // biome-ignore lint/suspicious/noConfusingVoidType: TanStack types the settled data as `void | undefined`.
    onSettled: (_d: void | undefined, _e: ApiError | null, { id }: FavouriteCall): Promise<unknown> =>
      Promise.all([
        qc.invalidateQueries({ queryKey: organisationKey('recipe', id) }),
        qc.invalidateQueries({ queryKey: ['explore'] }),
        qc.invalidateQueries({
          queryKey: ['recipes'],
          // Only lists that the heart decides membership of.
          predicate: (q: Query): boolean =>
            ((q.queryKey[1] === 'library' ? q.queryKey[2] : q.queryKey[3]) as { favourite?: boolean } | undefined)
              ?.favourite === true,
        }),
      ]),
  });
}

/** The recipes in one collection (those the viewer can still read), filtered and paged like the library. */
export const useCollectionRecipes = (
  collectionId: string,
  filters: RecipeFilters = {},
): UseInfiniteQueryResult<InfiniteData<RecipePage>, ApiError> =>
  useInfiniteQuery<RecipePage, ApiError, InfiniteData<RecipePage>, unknown[], number>({
    queryKey: ['recipes', 'collection', collectionId, cleanFilters(filters)],
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<RecipePage> =>
      unwrap(
        await api.GET('/collections/{id}/recipes', {
          params: { path: { id: collectionId }, query: { ...toApiQuery(filters), offset: pageParam } },
        }),
      ),
    initialPageParam: 0,
    getNextPageParam: (last: RecipePage): number | undefined => last.nextOffset ?? undefined,
  });

/** `mutate({ collectionId, recipeId })` saves a recipe the viewer can read into a collection (idempotent). */
export function useAddToCollection(): UseMutationResult<void, ApiError, { collectionId: string; recipeId: string }> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, { collectionId: string; recipeId: string }>({
    mutationFn: async ({ collectionId, recipeId }: { collectionId: string; recipeId: string }): Promise<void> => {
      unwrap(
        await api.PUT('/collections/{id}/recipes/{recipeId}', { params: { path: { id: collectionId, recipeId } } }),
      );
    },
    onSuccess: () => refreshOrganisation(qc),
  });
}

/** `mutate({ collectionId, recipeId })` takes a recipe out of a collection (idempotent); the recipe stays. */
export function useRemoveFromCollection(): UseMutationResult<
  void,
  ApiError,
  { collectionId: string; recipeId: string }
> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, { collectionId: string; recipeId: string }>({
    mutationFn: async ({ collectionId, recipeId }: { collectionId: string; recipeId: string }): Promise<void> => {
      unwrap(
        await api.DELETE('/collections/{id}/recipes/{recipeId}', { params: { path: { id: collectionId, recipeId } } }),
      );
    },
    onSuccess: () => refreshOrganisation(qc),
  });
}
