import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { fakeApi, jsonError, signedOut } from '@/testing';
import { homeGuard } from './home-guard';

const newClient = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });

test('a signed-in cook lands on the library', async () => {
  fakeApi({
    '/api/auth/get-session': () => Response.json({ user: { id: '1', name: 'Ada', emailVerified: true }, session: {} }),
  });
  await expect(homeGuard(newClient())).rejects.toMatchObject({ options: { to: '/recipes' } });
});

test('a visitor and a failed session lookup stay on the home page', async () => {
  for (const handler of [signedOut, () => jsonError(500, 'down')]) {
    fakeApi({ '/api/auth/get-session': handler });
    await expect(homeGuard(newClient())).resolves.toBeUndefined();
  }
});
