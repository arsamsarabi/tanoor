// Recipe server state. Every call goes through unwrap, so failures arrive as ApiError with the status
// (404 for a recipe you can't see, 409 for a stale edit) and the server's message.
import type { Schemas } from '@tanoor/api-client';
import {
  type InfiniteData,
  type Query,
  type QueryClient,
  type UseInfiniteQueryResult,
  type UseQueryResult,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';
import { keepOffline, readerId } from '@/hooks/offline/snapshots';
import type { RecipeFilters } from '@/schemas';
import { offline, readThrough } from '@/services';
import { cleanFilters, toApiQuery } from '@/services/recipe-search';

export type Recipe = Schemas['Recipe'];
export type RecipeSummary = Schemas['RecipeSummary'];
export type RecipeInput = Schemas['RecipeInput'];
export type RecipeCreate = Schemas['RecipeCreate'];
export type RecipeEdit = Schemas['RecipeEdit'];
export type RecipeVersionSummary = Schemas['RecipeVersionSummary'];
export type RecipeVersion = Schemas['RecipeVersion'];
export type Visibility = Recipe['visibility'];

export type RecipePage = Schemas['RecipeSummaryPage'];

/** The cook's library for these filters, a page at a time: `fetchNextPage` is "Load more", `hasNextPage` shows it. */
export const useRecipes = (filters: RecipeFilters = {}): UseInfiniteQueryResult<InfiniteData<RecipePage>, ApiError> =>
  useInfiniteQuery<RecipePage, ApiError, InfiniteData<RecipePage>, unknown[], number>({
    queryKey: ['recipes', 'library', cleanFilters(filters)],
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<RecipePage> =>
      unwrap(await api.GET('/recipes', { params: { query: { ...toApiQuery(filters), offset: pageParam } } })),
    initialPageParam: 0,
    getNextPageParam: (last: RecipePage): number | undefined => last.nextOffset ?? undefined,
  });

/** Every recipe loaded so far, in order. */
export const pagesItems = <T>(data: InfiniteData<{ items: T[] }> | undefined): T[] =>
  data?.pages.flatMap((p: { items: T[] }) => p.items) ?? [];

export const recipeKey = (id: string): string[] => ['recipes', id];
/** The recipe from the server; when the network fails, the device's snapshot of it (see services/offline). */
export function useRecipe(id: string): UseQueryResult<Recipe> {
  const qc = useQueryClient();
  return useQuery({
    queryKey: recipeKey(id),
    queryFn: (): Promise<Recipe> =>
      readThrough({
        online: async (): Promise<Recipe> => unwrap(await api.GET('/recipes/{id}', { params: { path: { id } } })),
        saved: (recipe: Recipe): Promise<void> => keepOffline(qc, recipe),
        snapshot: async (): Promise<Recipe | null> => (await offline.get(await readerId(qc), id))?.recipe ?? null,
        revoked: (): Promise<void> => offline.remove(id),
        signedOut: (): Promise<void> => offline.wipe(),
      }),
  });
}

export const useRecipeVersions = (id: string): UseQueryResult<RecipeVersionSummary[]> =>
  useQuery({
    queryKey: ['recipes', id, 'versions'],
    queryFn: async (): Promise<RecipeVersionSummary[]> =>
      unwrap(await api.GET('/recipes/{id}/versions', { params: { path: { id } } })),
  });

export const useRecipeVersion = (id: string, version: number): UseQueryResult<RecipeVersion> =>
  useQuery({
    queryKey: ['recipes', id, 'versions', version],
    queryFn: async (): Promise<RecipeVersion> =>
      unwrap(await api.GET('/recipes/{id}/versions/{version}', { params: { path: { id, version } } })),
  });

/** A recipe changed: drop every cached list and view of it, and keep the fresh copy we got back. */
const saved = (qc: QueryClient, recipe: Recipe): Promise<void> => {
  qc.setQueryData(recipeKey(recipe.id), recipe);
  // Explore and the filing lists show visibility, counts and labels too.
  return Promise.all([
    qc.invalidateQueries({
      queryKey: ['recipes'],
      predicate: (q: Query): boolean => q.queryKey[1] !== recipe.id || q.queryKey.length > 2,
    }),
    qc.invalidateQueries({ queryKey: ['explore'] }),
    qc.invalidateQueries({ queryKey: ['organisation'] }),
  ]).then((): void => undefined);
};

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useCreateRecipe() {
  const qc = useQueryClient();
  return useMutation<Recipe, ApiError, RecipeCreate>({
    mutationFn: async (body: RecipeCreate): Promise<Recipe> => unwrap(await api.POST('/recipes', { body })),
    onSuccess: (recipe: Recipe) => saved(qc, recipe),
  });
}

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useEditRecipe(id: string) {
  const qc = useQueryClient();
  return useMutation<Recipe, ApiError, RecipeEdit>({
    mutationFn: async (body: RecipeEdit): Promise<Recipe> =>
      unwrap(await api.PUT('/recipes/{id}', { params: { path: { id } }, body })),
    onSuccess: (recipe: Recipe) => saved(qc, recipe),
  });
}

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useSetRecipeVisibility(id: string) {
  const qc = useQueryClient();
  return useMutation<Recipe, ApiError, Visibility>({
    mutationFn: async (visibility: Visibility): Promise<Recipe> =>
      unwrap(await api.PUT('/recipes/{id}/visibility', { params: { path: { id } }, body: { visibility } })),
    onSuccess: (recipe: Recipe) => saved(qc, recipe),
  });
}

/** Marks your import as checked. */
// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useVerifyRecipe(id: string) {
  const qc = useQueryClient();
  return useMutation<Recipe, ApiError, void>({
    mutationFn: async (): Promise<Recipe> =>
      unwrap(await api.POST('/recipes/{id}/verify', { params: { path: { id } } })),
    onSuccess: (recipe: Recipe) => saved(qc, recipe),
  });
}

export interface RestoreRequest {
  /** The version to bring back. */
  readonly version: number;
  /** The recipe's version now; a stale one fails with 409. */
  readonly currentVersion: number;
}

/**
 * Restores an old version as a new one.
 * @example restore.mutate({ version: 1, currentVersion: 3 })
 */
// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useRestoreRecipeVersion(id: string) {
  const qc = useQueryClient();
  return useMutation<Recipe, ApiError, RestoreRequest>({
    mutationFn: async ({ version, currentVersion }: RestoreRequest): Promise<Recipe> =>
      unwrap(
        await api.POST('/recipes/{id}/versions/{version}/restore', {
          params: { path: { id, version } },
          body: { currentVersion },
        }),
      ),
    onSuccess: (recipe: Recipe) => saved(qc, recipe),
    // Someone saved meanwhile: fetch the history again, so the next try starts from what is there now.
    onError: (error: ApiError) =>
      error.status === 409 ? qc.invalidateQueries({ queryKey: recipeKey(id) }) : undefined,
  });
}

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useAdaptRecipe(id: string) {
  const qc = useQueryClient();
  return useMutation<Recipe, ApiError, void>({
    mutationFn: async (): Promise<Recipe> =>
      unwrap(await api.POST('/recipes/{id}/adaptations', { params: { path: { id } } })),
    onSuccess: (recipe: Recipe) => saved(qc, recipe),
  });
}

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useDeleteRecipe(id: string) {
  const qc = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: async (): Promise<void> => {
      unwrap(await api.DELETE('/recipes/{id}', { params: { path: { id } } }));
    },
    onSuccess: () => {
      qc.removeQueries({ queryKey: ['recipes', id] });
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['recipes'] }),
        qc.invalidateQueries({ queryKey: ['explore'] }),
        qc.invalidateQueries({ queryKey: ['organisation'] }),
      ]);
    },
  });
}

export type Family = Schemas['Family'];
export type FamilyNode = Schemas['FamilyNode'];

/** A recipe's adaptation family tree, as far as this viewer may see it. Works signed out for a Public recipe. */
export const useFamilyTree = (id: string): UseQueryResult<Family, ApiError> =>
  useQuery<Family, ApiError>({
    queryKey: ['lineage', id],
    retry: false,
    queryFn: async (): Promise<Family> => unwrap(await api.GET('/lineage/recipes/{id}', { params: { path: { id } } })),
  });
