import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { MotionConfig } from 'motion/react';
import type { ReactElement } from 'react';
import { AppDock, AppHeader } from '@/components';
import { useSession } from '@/hooks';
import { setupGuard } from '@/lib';

function Root(): ReactElement {
  const signedIn = Boolean(useSession().data);
  return (
    // Every animation honours the OS Reduce Motion setting: state still changes, just instantly.
    <MotionConfig reducedMotion="user">
      <AppHeader />
      {/* Room below the content, so the floating dock never hides the last item. */}
      <div className={signedIn ? 'pb-[calc(6rem+env(safe-area-inset-bottom))]' : undefined}>
        <Outlet />
      </div>
      {signedIn ? <AppDock /> : null}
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
