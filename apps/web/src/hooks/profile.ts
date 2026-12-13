import type { Schemas } from '@tanoor/api-client';
import { queryOptions, type UseQueryResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiError, api, authClient, unwrap } from '@/api';
import { sessionQuery } from './session';

export type Profile = Schemas['Profile'];
export type ProfilePatch = Schemas['ProfilePatch'];

export const profileQuery = queryOptions({
  queryKey: ['me', 'profile'],
  queryFn: async (): Promise<Profile> => unwrap(await api.GET('/me/profile')),
});
export const useProfile = (): UseQueryResult<Profile> => useQuery(profileQuery);

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation<Profile, ApiError, ProfilePatch>({
    scope: { id: 'profile' },
    mutationFn: async (body: ProfilePatch): Promise<Profile> => unwrap(await api.PATCH('/me/profile', { body })),
    onSuccess: async (profile: Profile): Promise<void> => {
      qc.setQueryData(profileQuery.queryKey, profile);
      // The header reads the name and photo from the session.
      await qc.invalidateQueries({ queryKey: sessionQuery.queryKey });
    },
  });
}

export interface PasswordChange {
  readonly currentPassword: string;
  readonly newPassword: string;
}

/** Changes the password and signs every other device out. */
// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useChangePassword() {
  return useMutation<void, { code?: string | undefined; message?: string | undefined }, PasswordChange>({
    mutationFn: async (change: PasswordChange): Promise<void> => {
      const { error } = await authClient.changePassword({ ...change, revokeOtherSessions: true });
      if (error) throw error;
    },
  });
}
