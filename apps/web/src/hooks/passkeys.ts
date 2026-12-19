// Passkeys: the signed-in person's list, adding and removing, and signing in with one. Better Auth's
// passkey client does the WebAuthn ceremony in the browser; failures become thrown AuthErrors like the other auth hooks.
import {
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { authClient } from '@/api';
import { AuthError, useEnterApp } from './auth';

export interface Passkey {
  readonly id: string;
  readonly name?: string | null | undefined;
  readonly createdAt?: string | Date | null | undefined;
  readonly deviceType: string;
  readonly backedUp: boolean;
}

const KEY = ['passkeys'] as const;
const refresh = (qc: QueryClient): Promise<unknown> => qc.invalidateQueries({ queryKey: KEY });

function unwrap<T>(res: { data: T | null; error: { message?: string; status: number; code?: string } | null }): T {
  if (res.error) throw new AuthError(res.error.message ?? '', res.error.status, res.error.code);
  return res.data as T;
}

/** The browser can make and use passkeys (it has WebAuthn). */
export const passkeysSupported = (): boolean =>
  typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined';

export const usePasskeys = (enabled: boolean): UseQueryResult<readonly Passkey[], AuthError> =>
  useQuery({
    queryKey: KEY,
    enabled,
    queryFn: async (): Promise<readonly Passkey[]> => unwrap(await authClient.passkey.listUserPasskeys()),
  });

export function useAddPasskey(): UseMutationResult<unknown, AuthError, string> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string): Promise<unknown> => unwrap(await authClient.passkey.addPasskey({ name })),
    onSettled: () => refresh(qc),
  });
}

export function useDeletePasskey(): UseMutationResult<unknown, AuthError, string> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<unknown> => unwrap(await authClient.passkey.deletePasskey({ id })),
    onSettled: () => refresh(qc),
  });
}

/** The sign-in button: asks the browser for a passkey, then enters the app like a password sign-in. */
export function useSignInWithPasskey(): UseMutationResult<unknown, AuthError, void> {
  const enterApp = useEnterApp();
  return useMutation({
    mutationFn: async (): Promise<unknown> => unwrap(await authClient.signIn.passkey()),
    onSuccess: enterApp,
  });
}

/**
 * Passkey autofill on the email field (conditional UI). Resolves once the browser has offered a passkey and
 * the person chose one; a dismissed or unsupported prompt is not an error here.
 */
export function useAutofillPasskey(): UseMutationResult<unknown, AuthError, void> {
  const enterApp = useEnterApp();
  return useMutation({
    mutationFn: async (): Promise<unknown> => {
      const res = await authClient.signIn.passkey({ autoFill: true });
      // An aborted or cancelled prompt comes back as an error without a status worth showing.
      return res.error ? null : res.data;
    },
    onSuccess: (data: unknown): Promise<void> | undefined => (data ? enterApp() : undefined),
  });
}

/** Conditional mediation is available: the browser can offer saved passkeys in the email field. */
export async function autofillSupported(): Promise<boolean> {
  if (!passkeysSupported()) return false;
  return (await window.PublicKeyCredential?.isConditionalMediationAvailable?.()) === true;
}
