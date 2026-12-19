// Sign in with Google or GitHub, and the providers linked to the signed-in account. Better Auth's client
// starts each flow with a redirect to the provider; coming back, the session cookie is the normal one.
import {
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { authClient } from '@/api';
import { AuthError } from './auth';

export type SocialProvider = 'google' | 'github';

/** One way into the account: `credential` is the password, anything else a linked provider. */
export interface LinkedAccount {
  readonly id: string;
  readonly providerId: string;
}

const KEY = ['accounts'] as const;
const refresh = (qc: QueryClient): Promise<unknown> => qc.invalidateQueries({ queryKey: KEY });

function unwrap<T>(res: { data: T | null; error: { message?: string; status: number; code?: string } | null }): T {
  if (res.error) throw new AuthError(res.error.message ?? '', res.error.status, res.error.code);
  return res.data as T;
}

export interface ProviderSignIn {
  readonly provider: SocialProvider;
  /** An invite link or household code from the sign-up page: carried through the provider and back. */
  readonly invite?: string | undefined;
  readonly household?: string | undefined;
}

/** Sends the browser to the provider. Failures come back to the sign-in page as `?error=`. */
export function useSignInWithProvider(): UseMutationResult<unknown, AuthError, ProviderSignIn> {
  return useMutation({
    mutationFn: async ({ provider, invite, household }: ProviderSignIn): Promise<unknown> =>
      unwrap(
        await authClient.signIn.social({
          provider,
          callbackURL: '/',
          errorCallbackURL: '/sign-in',
          ...(invite || household
            ? { additionalData: { ...(invite && { invite }), ...(household && { householdInvite: household }) } }
            : {}),
        }),
      ),
  });
}

export const useLinkedAccounts = (): UseQueryResult<readonly LinkedAccount[], AuthError> =>
  useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<readonly LinkedAccount[]> => unwrap(await authClient.listAccounts()),
  });

/** Adds a provider to the signed-in account; the browser returns to Settings (`?error=` if it failed). */
export function useLinkProvider(): UseMutationResult<unknown, AuthError, SocialProvider> {
  return useMutation({
    mutationFn: async (provider: SocialProvider): Promise<unknown> =>
      unwrap(
        await authClient.linkSocial({
          provider,
          callbackURL: '/settings/profile',
          errorCallbackURL: '/settings/profile',
        }),
      ),
  });
}

export function useUnlinkAccount(): UseMutationResult<unknown, AuthError, string> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (accountId: string): Promise<unknown> => unwrap(await authClient.unlinkAccount({ accountId })),
    onSettled: () => refresh(qc),
  });
}
