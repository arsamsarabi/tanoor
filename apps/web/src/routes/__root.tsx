import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { AppHeader } from '@/components';
import { setupGuard } from '@/lib';

function Root(): ReactElement {
  return (
    <>
      <AppHeader />
      <Outlet />
    </>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: ({
    context,
    location,
  }: {
    context: { queryClient: QueryClient };
    location: { pathname: string };
  }): Promise<void> => setupGuard(context.queryClient, location.pathname),
  component: Root,
});
