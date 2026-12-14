// Households, their invites and what is shared with them. The server enforces every role rule; screens only
// use the same core rules to hide what would be refused.
import type { Schemas } from '@tanoor/api-client';
import type { HouseholdRole, PermissionOverrides, ResourceType } from '@tanoor/core/households';
import {
  type InfiniteData,
  type QueryClient,
  type UseInfiniteQueryResult,
  type UseQueryResult,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type Household = Schemas['Household'];
export type HouseholdDetail = Schemas['HouseholdDetail'];
export type HouseholdInvite = Schemas['HouseholdInvite'];
export type CreatedHouseholdInvite = Schemas['CreatedHouseholdInvite'];
export type SharedResource = Schemas['SharedResource'];
export type ResourceGrant = Schemas['ResourceGrant'];
type SharedPage = Schemas['SharedResourcePage'];

const key = (...rest: string[]): string[] => ['households', ...rest];
const grantsKey = (type: ResourceType, id: string): string[] => ['households', 'grants', type, id];

/** Membership or sharing changed: households, and every list whose contents a grant decides. */
const refresh = (qc: QueryClient): Promise<unknown> =>
  Promise.all(
    [['households'], ['recipes'], ['organisation'], ['shopping-lists']].map((queryKey) =>
      qc.invalidateQueries({ queryKey }),
    ),
  );

export const useHouseholds = (): UseQueryResult<Household[], ApiError> =>
  useQuery({
    queryKey: key(),
    queryFn: async (): Promise<Household[]> => unwrap(await api.GET('/households')),
  });

export const useHousehold = (id: string): UseQueryResult<HouseholdDetail, ApiError> =>
  useQuery({
    queryKey: key(id),
    queryFn: async (): Promise<HouseholdDetail> =>
      unwrap(await api.GET('/households/{id}', { params: { path: { id } } })),
  });

/** Owner and admin only; `enabled` keeps others from asking. */
export const useHouseholdInvites = (id: string, enabled: boolean): UseQueryResult<HouseholdInvite[], ApiError> =>
  useQuery({
    queryKey: key(id, 'invites'),
    enabled,
    queryFn: async (): Promise<HouseholdInvite[]> =>
      unwrap(await api.GET('/households/{id}/invites', { params: { path: { id } } })),
  });

export const useHouseholdShared = (id: string): UseInfiniteQueryResult<InfiniteData<SharedPage>, ApiError> =>
  useInfiniteQuery<SharedPage, ApiError, InfiniteData<SharedPage>, string[], number>({
    queryKey: key(id, 'shared'),
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<SharedPage> =>
      unwrap(await api.GET('/households/{id}/shared', { params: { path: { id }, query: { offset: pageParam } } })),
    initialPageParam: 0,
    getNextPageParam: (last: SharedPage): number | undefined => last.nextOffset ?? undefined,
  });

/** The households one of your recipes or collections is shared with. */
export const useResourceGrants = (type: ResourceType, id: string): UseQueryResult<ResourceGrant[], ApiError> =>
  useQuery({
    queryKey: grantsKey(type, id),
    queryFn: async (): Promise<ResourceGrant[]> =>
      unwrap(
        await api.GET('/grants/{resourceType}/{resourceId}', {
          params: { path: { resourceType: type, resourceId: id } },
        }),
      ),
  });

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
function useChange<V, R>(run: (input: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation<R, ApiError, V>({ mutationFn: run, onSuccess: () => refresh(qc) });
}

// biome-ignore lint/nursery/useExplicitType: inferred from useChange.
export const useCreateHousehold = () =>
  useChange(async (name: string): Promise<Household> => unwrap(await api.POST('/households', { body: { name } })));

// biome-ignore lint/nursery/useExplicitType: inferred from useChange.
export const useUpdateHousehold = (id: string) =>
  useChange(
    async (patch: Schemas['HouseholdPatch']): Promise<Household> =>
      unwrap(await api.PATCH('/households/{id}', { params: { path: { id } }, body: patch })),
  );

// biome-ignore lint/nursery/useExplicitType: inferred from useChange.
export const useDeleteHousehold = (id: string) =>
  useChange(async (_: undefined): Promise<void> => {
    unwrap(await api.DELETE('/households/{id}', { params: { path: { id } } }));
  });

// biome-ignore lint/nursery/useExplicitType: inferred from useChange.
export const useSetMemberRole = (id: string) =>
  useChange(async ({ userId, roleName }: { userId: string; roleName: HouseholdRole }): Promise<void> => {
    unwrap(
      await api.PATCH('/households/{id}/members/{userId}', {
        params: { path: { id, userId } },
        body: { roleName },
      }),
    );
  });

/** Removes a member; with your own id, leaves. */
// biome-ignore lint/nursery/useExplicitType: inferred from useChange.
export const useRemoveMember = (id: string) =>
  useChange(async (userId: string): Promise<void> => {
    unwrap(await api.DELETE('/households/{id}/members/{userId}', { params: { path: { id, userId } } }));
  });

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useCreateHouseholdInvite(id: string) {
  const qc = useQueryClient();
  return useMutation<CreatedHouseholdInvite, ApiError, { roleName: HouseholdRole; email?: string }>({
    // The code is a one-time secret: don't keep it in the MutationCache once nothing observes the mutation.
    gcTime: 0,
    mutationFn: async (body: { roleName: HouseholdRole; email?: string }): Promise<CreatedHouseholdInvite> =>
      unwrap(await api.POST('/households/{id}/invites', { params: { path: { id } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: key(id, 'invites') }),
  });
}

// biome-ignore lint/nursery/useExplicitType: inferred from useChange.
export const useRevokeHouseholdInvite = (id: string) =>
  useChange(async (inviteId: string): Promise<void> => {
    unwrap(await api.DELETE('/households/{id}/invites/{inviteId}', { params: { path: { id, inviteId } } }));
  });

// biome-ignore lint/nursery/useExplicitType: inferred from useChange.
export const useAcceptHouseholdInvite = () =>
  useChange(
    async (code: string): Promise<Household> => unwrap(await api.POST('/household-invites/accept', { body: { code } })),
  );

export interface ShareChange {
  readonly householdId: string;
  readonly resourceType: ResourceType;
  readonly resourceId: string;
  readonly shared: boolean;
  /** Per-role overrides; left out, the role defaults apply. */
  readonly permissions?: PermissionOverrides;
}

/** Shares (replacing the grant's overrides), or stops sharing. */
// biome-ignore lint/nursery/useExplicitType: inferred from useChange.
export const useSetShared = () =>
  useChange(
    async ({ householdId: id, resourceType, resourceId, shared, permissions = {} }: ShareChange): Promise<void> => {
      const params = { path: { id, resourceType, resourceId } };
      const path = '/households/{id}/grants/{resourceType}/{resourceId}';
      unwrap(shared ? await api.PUT(path, { params, body: { permissions } }) : await api.DELETE(path, { params }));
    },
  );
