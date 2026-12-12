import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { fakeApi, instanceBody, jsonError, signedOut } from '@/testing';
import { exploreGuard } from './explore-guard';

const newClient = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const signedIn = (): Response => Response.json({ user: { id: '1', name: 'Ada', emailVerified: true }, session: {} });
const instance = (exploreSignedOut: boolean) => (): Response => Response.json(instanceBody({ exploreSignedOut }));

test('a signed-in cook sees Explore, whatever the setting says', async () => {
  fakeApi({ '/api/auth/get-session': signedIn, '/api/instance': instance(false) });
  await expect(exploreGuard(newClient())).resolves.toBeUndefined();
});

test('a visitor sees Explore when the instance shares it', async () => {
  fakeApi({ '/api/auth/get-session': signedOut, '/api/instance': instance(true) });
  await expect(exploreGuard(newClient())).resolves.toBeUndefined();
});

test('a visitor goes to sign in when the instance keeps Explore for members', async () => {
  fakeApi({ '/api/auth/get-session': signedOut, '/api/instance': instance(false) });
  await expect(exploreGuard(newClient())).rejects.toMatchObject({ options: { to: '/sign-in' } });
});

test('a failed session lookup counts as signed out; a failed instance lookup as not shared', async () => {
  fakeApi({ '/api/auth/get-session': () => jsonError(500, 'down'), '/api/instance': instance(true) });
  await expect(exploreGuard(newClient())).resolves.toBeUndefined();
  fakeApi({ '/api/auth/get-session': signedOut, '/api/instance': () => jsonError(500, 'down') });
  await expect(exploreGuard(newClient())).rejects.toMatchObject({ options: { to: '/sign-in' } });
});
