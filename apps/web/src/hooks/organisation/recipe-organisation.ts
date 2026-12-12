// What a cook has filed one recipe under (category, tags, collections, favourite), and the changes to it.
// Every change refreshes the lists that show it (see refreshOrganisation).
import type { Schemas } from '@tanoor/api-client';
import {
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseMutationResult,
  type UseQueryResult,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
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

/** `mutate({ id, favourite })` hearts (true) or un-hearts (false) any recipe the viewer can read; the id travels with the call so one hook serves a whole grid. */
export function useToggleFavourite(): UseMutationResult<void, ApiError, { id: string; favourite: boolean }> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, { id: string; favourite: boolean }>({
    mutationFn: async ({ id, favourite }: { id: string; favourite: boolean }): Promise<void> => {
      const params = { params: { path: { id } } };
      unwrap(
        favourite
          ? await api.PUT('/recipes/{id}/favourite', params)
          : await api.DELETE('/recipes/{id}/favourite', params),
      );
    },
    onSuccess: () => refreshOrganisation(qc),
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
