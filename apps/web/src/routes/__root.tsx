import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { MotionConfig } from 'motion/react';
import type { ReactElement } from 'react';
import { AppHeader } from '@/components';
import { setupGuard } from '@/lib';

function Root(): ReactElement {
  return (
    // Every animation honours the OS Reduce Motion setting: state still changes, just instantly.
    <MotionConfig reducedMotion="user">
      <AppHeader />
      <Outlet />
    </MotionConfig>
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
