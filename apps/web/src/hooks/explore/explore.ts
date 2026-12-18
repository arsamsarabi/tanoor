// Explore: Public recipes from everyone. Signed-out visitors get 401 (instance setting off) or 429 (rate limited)
// as an ApiError with that status, so the page can say which.
import type { Schemas } from '@tanoor/api-client';
import type { ExploreShow } from '@tanoor/core/recipes';
import {
  type InfiniteData,
  queryOptions,
  type UseInfiniteQueryResult,
  type UseQueryResult,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';
import type { ExploreSearch } from '@/schemas';
import { cleanFilters, toApiQuery } from '@/services/recipe-search';

export type ExploreRecipe = Schemas['ExploreRecipe'];
export type ExplorePage = Schemas['ExplorePage'];

/** Explore for these filters, sort (`newest` when none) and Show, a page at a time like `useRecipes`. */
export const useExplore = (
  search: ExploreSearch = {},
  show: ExploreShow = 'everyone',
  enabled = true,
): UseInfiniteQueryResult<InfiniteData<ExplorePage>, ApiError> =>
  useInfiniteQuery<ExplorePage, ApiError, InfiniteData<ExplorePage>, unknown[], number>({
    queryKey: ['explore', cleanFilters(search), show],
    enabled,
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<ExplorePage> =>
      unwrap(
        await api.GET('/explore', {
          params: { query: { ...toApiQuery(search), ...(show === 'everyone' ? {} : { show }), offset: pageParam } },
        }),
      ),
    initialPageParam: 0,
    getNextPageParam: (last: ExplorePage): number | undefined => last.nextOffset ?? undefined,
  });

const exploreShowQuery = queryOptions({
  queryKey: ['me', 'explore-show'],
  queryFn: async (): Promise<ExploreShow> => unwrap(await api.GET('/me/explore-show')).show,
});

/** The Show choice saved for this person; only fetched when signed in. */
export const useExploreShow = (signedIn: boolean): UseQueryResult<ExploreShow> =>
  useQuery({ ...exploreShowQuery, enabled: signedIn });

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useSaveExploreShow() {
  const qc = useQueryClient();
  return useMutation<ExploreShow, ApiError, ExploreShow>({
    scope: { id: 'explore-show' },
    mutationFn: async (show: ExploreShow): Promise<ExploreShow> =>
      unwrap(await api.PUT('/me/explore-show', { body: { show } })).show,
    onSuccess: (show: ExploreShow) => qc.setQueryData(exploreShowQuery.queryKey, show),
  });
}
