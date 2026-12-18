// Votes and comments on a shared recipe, and the admin's queue of reported comments. Every change reloads the
// recipe's engagement, since the counts and your own vote are part of it.
import type { Schemas } from '@tanoor/api-client';
import {
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type Engagement = Schemas['Engagement'];
export type Comment = Schemas['Comment'];
export type CommentReply = Comment['replies'][number];
export type CommentModerationItem = Schemas['CommentModerationItem'];
export type CommentReportInput = Schemas['ReportRecipe'];
export type ReviewModerationItem = Schemas['ReviewModerationItem'];
export type Vote = 1 | -1 | 0;

const key = (recipeId: string): string[] => ['engagement', recipeId];

export const useEngagement = (recipeId: string, enabled: boolean): UseQueryResult<Engagement, ApiError> =>
  useQuery<Engagement, ApiError>({
    queryKey: key(recipeId),
    enabled,
    retry: false,
    queryFn: async (): Promise<Engagement> =>
      unwrap(await api.GET('/engagement/recipes/{id}', { params: { path: { id: recipeId } } })),
  });

/** Runs `fn`, then reloads the recipe's engagement (and the admin queue, which a hide or delete changes). */
function useChange<V>(recipeId: string, fn: (v: V) => Promise<unknown>): UseMutationResult<void, ApiError, V> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, V>({
    mutationFn: async (v: V): Promise<void> => {
      await fn(v);
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: key(recipeId) }),
        qc.invalidateQueries({ queryKey: ['admin', 'comments'] }),
      ]),
  });
}

export const usePostComment = (
  recipeId: string,
): UseMutationResult<void, ApiError, { text: string; parentId: string | null }> =>
  useChange(recipeId, async (body: { text: string; parentId: string | null }) =>
    unwrap(await api.POST('/engagement/recipes/{id}/comments', { params: { path: { id: recipeId } }, body })),
  );

export type Review = Engagement['reviews'][number];

export const useSaveReview = (
  recipeId: string,
): UseMutationResult<void, ApiError, { rating: number; text: string | null }> =>
  useChange(recipeId, async (body: { rating: number; text: string | null }) =>
    unwrap(await api.PUT('/engagement/recipes/{id}/review', { params: { path: { id: recipeId } }, body })),
  );

export const useDeleteReview = (recipeId: string): UseMutationResult<void, ApiError, void> =>
  useChange(recipeId, async () =>
    unwrap(await api.DELETE('/engagement/recipes/{id}/review', { params: { path: { id: recipeId } } })),
  );

export const useVoteRecipe = (recipeId: string): UseMutationResult<void, ApiError, Vote> =>
  useChange(recipeId, async (value: Vote) =>
    unwrap(await api.PUT('/engagement/recipes/{id}/vote', { params: { path: { id: recipeId } }, body: { value } })),
  );

export const useVoteComment = (recipeId: string): UseMutationResult<void, ApiError, { id: string; value: Vote }> =>
  useChange(recipeId, async ({ id, value }: { id: string; value: Vote }) =>
    unwrap(await api.PUT('/engagement/comments/{id}/vote', { params: { path: { id } }, body: { value } })),
  );

export const useDeleteComment = (recipeId: string): UseMutationResult<void, ApiError, string> =>
  useChange(recipeId, async (id: string) =>
    unwrap(await api.DELETE('/engagement/comments/{id}', { params: { path: { id } } })),
  );

export const useReportComment = (
  recipeId: string,
): UseMutationResult<void, ApiError, { id: string; body: CommentReportInput }> =>
  useChange(recipeId, async ({ id, body }: { id: string; body: CommentReportInput }) =>
    unwrap(await api.POST('/engagement/comments/{id}/report', { params: { path: { id } }, body })),
  );

export const useCommentQueue = (): UseQueryResult<CommentModerationItem[], ApiError> =>
  useQuery<CommentModerationItem[], ApiError>({
    queryKey: ['admin', 'comments'],
    queryFn: async (): Promise<CommentModerationItem[]> => unwrap(await api.GET('/admin/comments')),
  });

type Moderation = { id: string; kind: 'hide' | 'unhide' | 'dismiss' | 'remove' };

export function useModerateComment(): UseMutationResult<void, ApiError, Moderation> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, Moderation>({
    mutationFn: async ({ id, kind }: Moderation): Promise<void> => {
      const params = { params: { path: { id } } };
      if (kind === 'dismiss') unwrap(await api.POST('/admin/comments/{id}/dismiss', params));
      else if (kind === 'remove') unwrap(await api.DELETE('/engagement/comments/{id}', params));
      else unwrap(await api.PUT('/admin/comments/{id}/hidden', { ...params, body: { hidden: kind === 'hide' } }));
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'comments'] }),
        qc.invalidateQueries({ queryKey: ['engagement'] }),
      ]),
  });
}

export const useReportReview = (
  recipeId: string,
): UseMutationResult<void, ApiError, { id: string; body: CommentReportInput }> =>
  useChange(recipeId, async ({ id, body }: { id: string; body: CommentReportInput }) =>
    unwrap(await api.POST('/engagement/reviews/{id}/report', { params: { path: { id } }, body })),
  );

export const useReviewQueue = (): UseQueryResult<ReviewModerationItem[], ApiError> =>
  useQuery<ReviewModerationItem[], ApiError>({
    queryKey: ['admin', 'reviews'],
    queryFn: async (): Promise<ReviewModerationItem[]> => unwrap(await api.GET('/admin/reviews')),
  });

export function useModerateReview(): UseMutationResult<void, ApiError, Moderation> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, Moderation>({
    mutationFn: async ({ id, kind }: Moderation): Promise<void> => {
      const params = { params: { path: { id } } };
      if (kind === 'dismiss') unwrap(await api.POST('/admin/reviews/{id}/dismiss', params));
      else if (kind === 'remove') unwrap(await api.DELETE('/admin/reviews/{id}', params));
      else unwrap(await api.PUT('/admin/reviews/{id}/hidden', { ...params, body: { hidden: kind === 'hide' } }));
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'reviews'] }),
        qc.invalidateQueries({ queryKey: ['engagement'] }),
      ]),
  });
}
