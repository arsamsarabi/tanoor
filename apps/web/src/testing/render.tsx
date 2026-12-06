import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import '@/lib/i18n';

type Router = ReturnType<typeof makeRouter>;

function makeRouter(ui: ReactElement, route: string) {
  const root = createRootRoute({ component: () => ui });
  return createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: [route] }) });
}

/**
 * Renders a page with a fresh QueryClient (no retries) and a memory router, so links and
 * `navigate()` work. Read `router.state.location` to assert where the page sent the user. The page
 * renders once the router has loaded, so find elements with `findBy*`.
 */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/' }: { route?: string } = {},
): { queryClient: QueryClient; router: Router; unmount: () => void } {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const router = makeRouter(ui, route);
  const { unmount } = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { queryClient, router, unmount };
}
