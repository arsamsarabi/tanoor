import { afterEach, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useCreateAdmin } from './auth';
import { useInstance } from './instance';
import { isAdmin, sessionQuery } from './session';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('useInstance reads /api/instance', async () => {
  globalThis.fetch = mock(async () =>
    Response.json({
      name: 'Tanoor',
      needsSetup: true,
      onboarded: false,
      registration: 'single_user',
      exploreSignedOut: false,
      reportButton: false,
      social: false,
      passwordReset: false,
      emailVerification: false,
      features: { subscriptions: false },
    }),
  ) as unknown as typeof fetch;
  const qc = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useInstance(), { wrapper });
  await waitFor(() => expect(result.current.data?.needsSetup).toBe(true));
});

test('isAdmin is true only for the admin role', () => {
  const s = (role?: string): Parameters<typeof isAdmin>[0] =>
    ({ user: { id: '1', role }, session: {} }) as unknown as Parameters<typeof isAdmin>[0];
  expect(isAdmin(s('admin'))).toBe(true);
  expect(isAdmin(s('user'))).toBe(false);
  expect(isAdmin(null)).toBe(false);
});

test('a failed session lookup throws instead of looking signed out', async () => {
  globalThis.fetch = mock(async () => Response.json({ message: 'down' }, { status: 500 })) as unknown as typeof fetch;
  await expect(new QueryClient().fetchQuery({ ...sessionQuery, retry: false })).rejects.toThrow();
});

function adminHook(handlers: { signUp: () => Response; signIn: () => Response }): {
  paths: string[];
  wrapper: ({ children }: { children: ReactNode }) => ReactNode;
} {
  const paths: string[] = [];
  globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(new Request(new URL(String(input), 'http://localhost:3000'), init).url).pathname;
    paths.push(path);
    if (path.endsWith('/sign-up/email')) return handlers.signUp();
    if (path.endsWith('/sign-in/email')) return handlers.signIn();
    return Response.json(null);
  }) as unknown as typeof fetch;
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactNode => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { paths, wrapper };
}
const admin = { name: 'Ada', email: 'ada@example.com', password: 'correct horse battery', setupCode: '1234' };

test('useCreateAdmin: a retry after a failed sign-in does not sign up again', async () => {
  let signInOk = false;
  const { paths, wrapper } = adminHook({
    signUp: () => Response.json({ token: null, user: { id: '1' } }),
    signIn: () =>
      signInOk ? Response.json({ token: 't', user: { id: '1' } }) : Response.json({ message: 'down' }, { status: 500 }),
  });
  const { result } = renderHook(() => useCreateAdmin(), { wrapper });
  result.current.mutate(admin);
  await waitFor(() => expect(result.current.isError).toBe(true));
  signInOk = true;
  result.current.mutate(admin);
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(paths.filter((p) => p.endsWith('/sign-up/email'))).toHaveLength(1);
  expect(paths.filter((p) => p.endsWith('/sign-in/email'))).toHaveLength(2);
});

test('useCreateAdmin: skips sign-in when sign-up already returned a session token', async () => {
  const { paths, wrapper } = adminHook({
    signUp: () => Response.json({ token: 't', user: { id: '1' } }),
    signIn: () => Response.json({ token: 'x', user: { id: '1' } }),
  });
  const { result } = renderHook(() => useCreateAdmin(), { wrapper });
  result.current.mutate(admin);
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(paths.some((p) => p.endsWith('/sign-in/email'))).toBe(false);
});
