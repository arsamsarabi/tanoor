import { afterEach, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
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
