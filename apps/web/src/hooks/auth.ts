// Sign-in, sign-up, sign-out and password recovery. Better Auth's client resolves with `{ error }`
// instead of throwing; these hooks turn that into thrown `AuthError`s so mutations see failures.
import { type UseMutationResult, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { authClient } from '@/api';
import { offline } from '@/services';
import { sessionQuery } from './session';

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Better Auth's machine-readable error code, when the server set one (e.g. `WRONG_SETUP_CODE`). */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Throws an AuthError for a failed Better Auth call. */
function unwrap<T>(res: { data: T | null; error: { message?: string; status: number; code?: string } | null }): T {
  if (res.error) throw new AuthError(res.error.message ?? '', res.error.status, res.error.code);
  return res.data as T;
}

/** A session now exists: refetch it (route guards read it from the cache), then go home. */
export function useEnterApp(): () => Promise<void> {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async (): Promise<void> => {
    // Refetch now and wait, even with no observer, so the next route guard reads the new session.
    await qc.fetchQuery({ ...sessionQuery, staleTime: 0 });
    await navigate({ to: '/' });
  };
}

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

export function useSignIn(): UseMutationResult<unknown, AuthError, Credentials> {
  const enterApp = useEnterApp();
  return useMutation({
    mutationFn: async (c: Credentials): Promise<unknown> => unwrap(await authClient.signIn.email(c)),
    onSuccess: enterApp,
  });
}

export interface SignUpInput extends Credentials {
  readonly name: string;
  /** Sent as `x-tanoor-invite`. */
  readonly invite?: string | undefined;
  /** Sent as `x-tanoor-household-invite`: the new account joins that household. */
  readonly household?: string | undefined;
  /** Sent as `x-tanoor-setup-code` (the first account only). */
  readonly setupCode?: string;
  /** Turnstile's token, on an instance that asks for one. */
  readonly captcha?: string;
}

/** Resolves with Better Auth's sign-up body; `token` is null while the email still needs confirming. */
export function useSignUp(): UseMutationResult<{ token: string | null }, AuthError, SignUpInput> {
  const enterApp = useEnterApp();
  return useMutation({
    mutationFn: async ({
      name,
      email,
      password,
      invite,
      household,
      setupCode,
      captcha,
    }: SignUpInput): Promise<{ token: string | null }> => {
      const headers: Record<string, string> = {};
      if (invite) headers['x-tanoor-invite'] = invite;
      if (household) headers['x-tanoor-household-invite'] = household;
      if (setupCode) headers['x-tanoor-setup-code'] = setupCode;
      if (captcha) headers['x-captcha-response'] = captcha;
      return unwrap(await authClient.signUp.email({ name, email, password }, { headers }));
    },
    // Returned, so the mutation stays pending until the session is fetched; a failure there becomes its error.
    onSuccess: (data: { token: string | null }): Promise<void> | undefined => (data.token ? enterApp() : undefined),
  });
}

export function useSignOut(): UseMutationResult<unknown, Error, void> {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async (): Promise<unknown> => {
      // Before signing out, so nothing of this account's stays on a shared device even if the request fails.
      // Best effort: a broken cache must never keep someone signed in.
      await offline.wipe().catch((e: unknown) => console.error('offline wipe', e));
      return unwrap(await authClient.signOut());
    },
    onSuccess: async (): Promise<void> => {
      // Set, don't just invalidate: route guards read the cache with ensureQueryData and would see the old session.
      // Clear first, so nothing user-scoped (invites, settings) lingers on a shared device; then the session is known to be gone.
      qc.clear();
      qc.setQueryData(sessionQuery.queryKey, null);
      // Signing out is an explicit leave: an editor's unsaved-changes blocker must not hold the signed-out user there.
      await navigate({ to: '/', ignoreBlocker: true });
    },
  });
}

/** Deletes your own account (password required when it has one), then leaves like a sign-out: nothing of it stays on this device. */
export function useDeleteAccount(): UseMutationResult<unknown, AuthError, string> {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    // No password for accounts that sign in with a provider or a passkey: a fresh session is the proof.
    mutationFn: async (password: string): Promise<unknown> =>
      unwrap(await authClient.deleteUser(password ? { password } : {})),
    onSuccess: async (): Promise<void> => {
      await offline.wipe().catch((e: unknown) => console.error('offline wipe', e));
      qc.clear();
      qc.setQueryData(sessionQuery.queryKey, null);
      await navigate({ to: '/', ignoreBlocker: true });
    },
  });
}

export function useRequestPasswordReset(): UseMutationResult<unknown, AuthError, string> {
  return useMutation({
    mutationFn: async (email: string): Promise<unknown> =>
      unwrap(await authClient.requestPasswordReset({ email, redirectTo: '/reset-password' })),
  });
}

export function useResetPassword(): UseMutationResult<unknown, AuthError, { newPassword: string; token: string }> {
  return useMutation({
    mutationFn: async (input: { newPassword: string; token: string }): Promise<unknown> =>
      unwrap(await authClient.resetPassword(input)),
  });
}

/** Refetches the session once on mount, for pages a link lands on after the server may have signed the user in. */
export function useRefreshSessionOnMount(enabled: boolean): void {
  const qc = useQueryClient();
  useEffect(() => {
    if (enabled) void qc.invalidateQueries({ queryKey: ['session'] });
  }, [enabled, qc]);
}

export interface AdminInput extends Credentials {
  readonly name: string;
  readonly setupCode: string;
  /** Turnstile's token, on an instance that asks for one. */
  readonly captcha?: string;
}

/**
 * First-run: creates the admin with the setup code, then signs in (with email confirmation on, sign-up
 * alone makes no session). Resolves once the session and instance are fresh, so the setup page moves on.
 */
export function useCreateAdmin(): UseMutationResult<unknown, AuthError, AdminInput> & {
  /** The account exists: only signing in is left, so the form must keep the same email and password. */
  readonly accountCreated: boolean;
} {
  const qc = useQueryClient();
  // Set once sign-up succeeds, so a retry after a failed sign-in doesn't sign up (and hit the setup code) again.
  const created = useRef(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const mutation = useMutation<unknown, AuthError, AdminInput>({
    mutationFn: async ({ name, email, password, setupCode, captcha }: AdminInput): Promise<unknown> => {
      if (!created.current) {
        const headers: Record<string, string> = { 'x-tanoor-setup-code': setupCode };
        if (captcha) headers['x-captcha-response'] = captcha;
        const signedUp = unwrap(await authClient.signUp.email({ name, email, password }, { headers }));
        created.current = true;
        setAccountCreated(true);
        // A token means sign-up already made a session; signing in again would make a duplicate.
        if (signedUp?.token) return signedUp;
      }
      return unwrap(await authClient.signIn.email({ email, password }));
    },
    onSuccess: async (): Promise<void> => {
      await Promise.all([
        qc.fetchQuery({ ...sessionQuery, staleTime: 0 }),
        qc.invalidateQueries({ queryKey: ['instance'] }),
      ]);
    },
  });
  return { ...mutation, accountCreated };
}
