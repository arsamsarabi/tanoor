import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { SetupPage } from '@/pages';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { setupGuard } from './setup-guard';

const newClient = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });

test('a failing /api/instance does not redirect, and the page shows its error state', async () => {
  fakeApi({ '/api/instance': () => jsonError(500, 'down'), '/api/auth/get-session': signedOut });
  await expect(setupGuard(newClient(), '/')).resolves.toBeUndefined();
  renderWithProviders(<SetupPage />, { route: '/setup' });
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't reach this Tanoor");
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('a fresh instance redirects to /setup', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ needsSetup: true, onboarded: false })),
    '/api/auth/get-session': signedOut,
  });
  await expect(setupGuard(newClient(), '/')).rejects.toMatchObject({ options: { to: '/setup' } });
});
