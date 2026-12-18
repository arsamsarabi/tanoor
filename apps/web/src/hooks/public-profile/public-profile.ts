// A cook's public page. Visitors may get 401 (the instance keeps Explore for members), 404 (no such page or it
// is off) or 429 (rate limited), as an ApiError with that status, so the page can say which.
import type { Schemas } from '@tanoor/api-client';
import {
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';
import type { ExplorePage } from '@/hooks/explore';

export type PublicProfile = Schemas['PublicProfile'];

export const usePublicProfile = (handle: string): UseQueryResult<PublicProfile, ApiError> =>
  useQuery<PublicProfile, ApiError>({
    queryKey: ['profiles', handle],
    queryFn: async (): Promise<PublicProfile> =>
      unwrap(await api.GET('/profiles/{handle}', { params: { path: { handle } } })),
    retry: false,
  });

export const usePublicProfileRecipes = (
  handle: string,
  enabled: boolean,
): UseInfiniteQueryResult<InfiniteData<ExplorePage>, ApiError> =>
  useInfiniteQuery<ExplorePage, ApiError, InfiniteData<ExplorePage>, unknown[], number>({
    queryKey: ['profiles', handle, 'recipes'],
    enabled,
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<ExplorePage> =>
      unwrap(
        await api.GET('/profiles/{handle}/recipes', {
          params: { path: { handle }, query: { offset: pageParam } },
        }),
      ),
    initialPageParam: 0,
    getNextPageParam: (last: ExplorePage): number | undefined => last.nextOffset ?? undefined,
  });
