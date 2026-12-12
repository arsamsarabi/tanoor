// Explore: Public recipes from everyone. Signed-out visitors get 401 (instance setting off) or 429 (rate limited)
// as an ApiError with that status, so the page can say which.
import type { Schemas } from '@tanoor/api-client';
import { type InfiniteData, type UseInfiniteQueryResult, useInfiniteQuery } from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';
import type { ExploreSearch } from '@/schemas';
import { cleanFilters, toApiQuery } from '@/services/recipe-search';

export type ExploreRecipe = Schemas['ExploreRecipe'];
export type ExplorePage = Schemas['ExplorePage'];

/** Explore for these filters and sort (`newest` when none), a page at a time like `useRecipes`. */
export const useExplore = (search: ExploreSearch = {}): UseInfiniteQueryResult<InfiniteData<ExplorePage>, ApiError> =>
  useInfiniteQuery<ExplorePage, ApiError, InfiniteData<ExplorePage>, unknown[], number>({
    queryKey: ['explore', cleanFilters(search)],
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<ExplorePage> =>
      unwrap(await api.GET('/explore', { params: { query: { ...toApiQuery(search), offset: pageParam } } })),
    initialPageParam: 0,
    getNextPageParam: (last: ExplorePage): number | undefined => last.nextOffset ?? undefined,
  });
