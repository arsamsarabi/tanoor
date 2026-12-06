// Sign-in, sign-up, sign-out and password recovery. Better Auth's client resolves with `{ error }`
// instead of throwing; these hooks turn that into thrown `AuthError`s so mutations see failures.
import { type UseMutationResult, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { authClient } from '@/api';
import { sessionQuery } from './session';

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Throws an AuthError for a failed Better Auth call. */
function unwrap<T>(res: { data: T | null; error: { message?: string; status: number } | null }): T {
  if (res.error) throw new AuthError(res.error.message ?? '', res.error.status);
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
  readonly invite?: string;
  /** Sent as `x-tanoor-setup-code` (the first account only). */
  readonly setupCode?: string;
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
      setupCode,
    }: SignUpInput): Promise<{ token: string | null }> => {
      const headers: Record<string, string> = {};
      if (invite) headers['x-tanoor-invite'] = invite;
      if (setupCode) headers['x-tanoor-setup-code'] = setupCode;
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
    mutationFn: async (): Promise<unknown> => unwrap(await authClient.signOut()),
    onSuccess: async (): Promise<void> => {
      // Set, don't just invalidate: route guards read the cache with ensureQueryData and would see the old session.
      qc.setQueryData(sessionQuery.queryKey, null);
      await navigate({ to: '/' });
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

/**
 * Keeps a one-time secret from the URL (`?token=`, `?invite=`) in state and removes it from the address
 * bar and history, so it isn't left behind in a screenshot or a shared link.
 */
export function useStashedSearchParam(name: string, value: string | undefined): string | undefined {
  const navigate = useNavigate();
  const [stashed, setStashed] = useState(value);
  useEffect(() => {
    if (!value) return;
    setStashed(value);
    void navigate({
      to: '.',
      search: ((prev: Record<string, unknown>) => ({ ...prev, [name]: undefined })) as never,
      replace: true,
    });
  }, [name, value, navigate]);
  return value ?? stashed;
}

export interface AdminInput extends Credentials {
  readonly name: string;
  readonly setupCode: string;
}

/**
 * First-run: creates the admin with the setup code, then signs in (with email confirmation on, sign-up
 * alone makes no session). Resolves once the session and instance are fresh, so the setup page moves on.
 */
export function useCreateAdmin(): UseMutationResult<unknown, AuthError, AdminInput> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, email, password, setupCode }: AdminInput): Promise<unknown> => {
      unwrap(
        await authClient.signUp.email({ name, email, password }, { headers: { 'x-tanoor-setup-code': setupCode } }),
      );
      return unwrap(await authClient.signIn.email({ email, password }));
    },
    onSuccess: async (): Promise<void> => {
      await Promise.all([
        qc.fetchQuery({ ...sessionQuery, staleTime: 0 }),
        qc.invalidateQueries({ queryKey: ['instance'] }),
      ]);
    },
  });
}
