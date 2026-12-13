import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet, useLocation } from '@tanstack/react-router';
import { type FeatureBundle, LazyMotion, MotionConfig } from 'motion/react';
import { Direction } from 'radix-ui';
import { lazy, type ReactElement, Suspense, useEffect } from 'react';
import { AppHeader, NeedsConnection, OfflineBanner } from '@/components';
import { useDocumentDirection, useOnline, useSession } from '@/hooks';
import { LiveRegion, setupGuard } from '@/lib';
import { needsConnection } from '@/services';

// Kept out of the first bundle: the dock and its animation code are for signed-in cooks only.
const AppDock = lazy(() => import('@/components/app-dock').then((module) => ({ default: module.AppDock })));
const Toaster = lazy(() => import('@/components/ui/sonner').then((module) => ({ default: module.Toaster })));
const loadMotionFeatures = (): Promise<FeatureBundle> =>
  import('@/lib/motion-features').then((module) => module.default);

// Setup and the account pages are single tasks: the dock's links would only lead away from them.
const NO_DOCK: ReadonlySet<string> = new Set([
  '/setup',
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/welcome',
]);

// Cooking mode and the full-screen recipe take the whole screen: no header, no dock.
const isCooking = (pathname: string): boolean => /^\/recipes\/[^/]+\/(cook|full)\/?$/.test(pathname);

function Root(): ReactElement {
  const { pathname } = useLocation();
  const cooking = isCooking(pathname);
  const docked = Boolean(useSession().data) && !NO_DOCK.has(pathname) && !cooking;
  const dir = useDocumentDirection();
  const online = useOnline();
  // The full-screen recipe asks the browser to fill the screen; leaving it and cooking mode gives the screen back.
  useEffect(() => {
    if (!cooking && document.fullscreenElement) void document.exitFullscreen().catch((): void => {});
  }, [cooking]);
  return (
    // Radix menus, tabs and their arrow keys follow <html dir>, as does the dock.
    // Every animation honours the OS Reduce Motion setting: state still changes, just instantly.
    // LazyMotion with m.* components loads only the DOM animation features, after first render; strict rejects a stray motion.*.
    <Direction.Provider dir={dir}>
      <LazyMotion features={loadMotionFeatures} strict>
        <MotionConfig reducedMotion="user">
          {cooking ? null : <OfflineBanner />}
          {cooking ? null : <AppHeader />}
          {/* Room below the content, so the floating dock never hides the last item. */}
          <div className={docked ? 'pb-[calc(6rem+env(safe-area-inset-bottom))]' : undefined}>
            {online || !needsConnection(pathname) ? <Outlet /> : <NeedsConnection />}
          </div>
          {docked ? (
            <Suspense fallback={null}>
              <AppDock />
            </Suspense>
          ) : null}
          <LiveRegion />
          <Suspense fallback={null}>
            <Toaster />
          </Suspense>
        </MotionConfig>
      </LazyMotion>
    </Direction.Provider>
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
