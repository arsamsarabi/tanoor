// API token server state.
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

export type ApiTokens = Schemas['ApiTokens'];
export type ApiToken = Schemas['ApiToken'];
export type NewApiToken = Schemas['NewApiToken'];
export type CreatedApiToken = Schemas['CreatedApiToken'];

const KEY = ['api-tokens'] as const;
const refresh = (qc: QueryClient): Promise<unknown> => qc.invalidateQueries({ queryKey: KEY });

export const useApiTokens = (): UseQueryResult<ApiTokens, ApiError> =>
  useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<ApiTokens> => unwrap(await api.GET('/api-tokens')),
  });

// The secret is returned to the caller and never put in the query cache.
export function useCreateApiToken(): UseMutationResult<CreatedApiToken, ApiError, NewApiToken> {
  const qc = useQueryClient();
  return useMutation<CreatedApiToken, ApiError, NewApiToken>({
    mutationFn: async (body: NewApiToken): Promise<CreatedApiToken> => unwrap(await api.POST('/api-tokens', { body })),
    gcTime: 0,
    onSuccess: () => refresh(qc),
  });
}

export function useRevokeApiToken(): UseMutationResult<void, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: async (id: string): Promise<void> => {
      unwrap(await api.DELETE('/api-tokens/{id}', { params: { path: { id } } }));
    },
    onSettled: () => refresh(qc),
  });
}

export type AdminApiTokens = Schemas['AdminApiTokens'];
export type AdminApiToken = Schemas['AdminApiToken'];
export type AdminTokenSort = 'recent' | 'usage';

/** Operator view: a page of every token on the instance. */
export const useAdminApiTokens = (
  sort: AdminTokenSort,
  offset: number,
  limit: number,
): UseQueryResult<AdminApiTokens, ApiError> =>
  useQuery({
    queryKey: ['admin-api-tokens', sort, offset, limit],
    queryFn: async (): Promise<AdminApiTokens> =>
      unwrap(await api.GET('/admin/api-tokens', { params: { query: { sort, offset, limit } } })),
  });

export function useRevokeAnyApiToken(): UseMutationResult<void, ApiError, string> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: async (id: string): Promise<void> => {
      unwrap(await api.DELETE('/admin/api-tokens/{id}', { params: { path: { id } } }));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['admin-api-tokens'] }),
  });
}
