import type { Schemas } from '@tanoor/api-client';
import { queryOptions, type UseQueryResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';

export type Invite = Schemas['Invite'];
export type CreatedInvite = Schemas['CreatedInvite'];

export const invitesQuery = queryOptions({
  queryKey: ['admin', 'invites'],
  queryFn: async (): Promise<Invite[]> => {
    const { data, error } = await api.GET('/admin/invites');
    if (error || !data) throw new Error(error?.error ?? 'Could not load the invite links');
    return data;
  },
});

export const useInvites = (): UseQueryResult<Invite[]> => useQuery(invitesQuery);

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useCreateInvite() {
  const qc = useQueryClient();
  return useMutation({
    // The link is a one-time secret: don't keep it in the MutationCache once nothing observes the mutation.
    gcTime: 0,
    mutationFn: async (): Promise<CreatedInvite> => {
      const { data, error } = await api.POST('/admin/invites');
      if (error || !data) throw new Error(error?.error ?? 'Could not create the invite link');
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: invitesQuery.queryKey }),
  });
}

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useRevokeInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const { error, response } = await api.DELETE('/admin/invites/{id}', { params: { path: { id } } });
      // 404: already gone (revoked in another tab), which is what the admin wanted.
      if (error && response.status !== 404) throw new Error(error.error ?? 'Could not revoke the invite link');
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: invitesQuery.queryKey }),
  });
}
