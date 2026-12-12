import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { fakeApi, jsonError, signedOut } from '@/testing';
import { adminGuard } from './admin-guard';

const newClient = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const session = (role: string): Response =>
  Response.json({ user: { id: '1', name: 'Ada', role, emailVerified: true }, session: {} });

test('the admin passes', async () => {
  fakeApi({ '/api/auth/get-session': () => session('admin') });
  await expect(adminGuard(newClient())).resolves.toBeUndefined();
});

test('a regular user, a visitor and a failed session lookup are sent home', async () => {
  for (const handler of [() => session('user'), signedOut, () => jsonError(500, 'down')]) {
    fakeApi({ '/api/auth/get-session': handler });
    await expect(adminGuard(newClient())).rejects.toMatchObject({ options: { to: '/' } });
  }
});

test('offline it lets the page through instead of sending the admin home', async () => {
  Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  try {
    await expect(adminGuard(newClient())).resolves.toBeUndefined();
  } finally {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  }
});
