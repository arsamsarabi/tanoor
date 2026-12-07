import { expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import '@/lib/i18n';
import { fakeApi, instanceBody } from '@/testing';
import { routeTree } from './routeTree.gen';

const admin = (): Response =>
  Response.json({ user: { id: '1', name: 'Ada', role: 'admin', emailVerified: true }, session: {} });

const makeRouter = (path: string, queryClient: QueryClient) =>
  createRouter({ routeTree, context: { queryClient }, history: createMemoryHistory({ initialEntries: [path] }) });

function renderApp(path: string): ReturnType<typeof makeRouter> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = makeRouter(path, queryClient);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

test('the dock stays off /setup for a signed-in admin who has not finished setup', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ onboarded: false })),
    '/api/auth/get-session': admin,
  });
  const router = renderApp('/setup');
  expect(await screen.findByRole('heading', { level: 2, name: "What's this Tanoor for?" })).toBeTruthy();
  expect(router.state.location.pathname).toBe('/setup');
  // Once the session has loaded (the account menu shows), the shell has decided: no dock and no room left for one.
  expect(await screen.findByRole('button', { name: 'Your account' })).toBeTruthy();
  expect(document.querySelector('[class*="safe-area-inset-bottom"]')).toBeNull();
  expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
});

test('the dock shows on the signed-in app', async () => {
  fakeApi({ '/api/instance': () => Response.json(instanceBody()), '/api/auth/get-session': admin });
  renderApp('/settings/preferences');
  expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
});
