import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { offline } from '@/services';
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

test('a network failure on a device with a known user lets the page through; with no known user it redirects', async () => {
  fakeApi({
    '/api/auth/get-session': () => {
      throw new TypeError('Failed to fetch');
    },
  });
  await offline.wipe();
  await expect(signedInGuard(newClient())).rejects.toMatchObject({ options: { to: '/sign-in' } });
  await offline.noteSession('u1');
  await expect(signedInGuard(newClient())).resolves.toBeUndefined();
  await offline.wipe();
});
