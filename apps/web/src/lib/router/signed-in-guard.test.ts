import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { fakeApi, jsonError, signedOut } from '@/testing';
import { signedInGuard } from './signed-in-guard';

const newClient = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });

test('a signed-in cook passes', async () => {
  fakeApi({
    '/api/auth/get-session': () => Response.json({ user: { id: '1', name: 'Ada', emailVerified: true }, session: {} }),
  });
  await expect(signedInGuard(newClient())).resolves.toBeUndefined();
});

test('a visitor and a failed session lookup go to sign in', async () => {
  for (const handler of [signedOut, () => jsonError(500, 'down')]) {
    fakeApi({ '/api/auth/get-session': handler });
    await expect(signedInGuard(newClient())).rejects.toMatchObject({ options: { to: '/sign-in' } });
  }
});

test('offline it lets the page through (which says it needs a connection) instead of sending a cook to sign in', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  try {
    await expect(signedInGuard(newClient())).resolves.toBeUndefined();
  } finally {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  }
});
