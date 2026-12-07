import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { type FeatureBundle, LazyMotion, MotionConfig } from 'motion/react';
import { lazy, type ReactElement, Suspense } from 'react';
import { AppHeader } from '@/components';
import { useSession } from '@/hooks';
import { setupGuard } from '@/lib';

// Kept out of the first bundle: the dock and its animation code are for signed-in cooks only.
const AppDock = lazy(() => import('@/components/app-dock').then((module) => ({ default: module.AppDock })));
const Toaster = lazy(() => import('@/components/ui/sonner').then((module) => ({ default: module.Toaster })));
const loadMotionFeatures = (): Promise<FeatureBundle> =>
  import('@/lib/motion-features').then((module) => module.default);

function Root(): ReactElement {
  const signedIn = Boolean(useSession().data);
  return (
    // Every animation honours the OS Reduce Motion setting: state still changes, just instantly.
    // LazyMotion with m.* components loads only the DOM animation features, after first render; strict rejects a stray motion.*.
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <AppHeader />
        {/* Room below the content, so the floating dock never hides the last item. */}
        <div className={signedIn ? 'pb-[calc(6rem+env(safe-area-inset-bottom))]' : undefined}>
          <Outlet />
        </div>
        {signedIn ? (
          <Suspense fallback={null}>
            <AppDock />
          </Suspense>
        ) : null}
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      </MotionConfig>
    </LazyMotion>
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
