// One dock tile: a router link that lifts 4 px onto the dock-hover pill on hover, with its name above. Keyboard
// focus shows the pill and name at once (the parent passes shouldReduceMotion for it).
import { Link, type LinkProps, useLocation } from '@tanstack/react-router';
import { AnimatePresence, m } from 'motion/react';
import type { ReactElement, FocusEvent as ReactFocusEvent, ReactNode } from 'react';
import { easeOut, springSoft } from '@/lib/motion';
import { cn } from '@/lib/utils';

const MotionLink = m.create(Link);

export interface DockItem {
  icon: ReactNode;
  id: string;
  label: string;
  /** The view's main action: drawn on `primary`. */
  primary?: boolean;
  to: LinkProps['to'];
  /** Other addresses that belong to this tile, so it stays marked there. */
  also?: readonly string[];
}

export interface DockIconProps {
  item: DockItem;
  /** Hovered with a real pointer, or focused from the keyboard. */
  active: boolean;
  onFocusItem: (event: ReactFocusEvent<HTMLAnchorElement>) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  shouldReduceMotion: boolean;
}

export const DockIcon = ({
  item,
  active,
  onFocusItem,
  onPointerEnter,
  onPointerLeave,
  shouldReduceMotion,
}: DockIconProps): ReactElement => {
  const { pathname } = useLocation();
  // The tile's own address is the page itself, which the router marks.
  const within =
    pathname !== item.to && item.also?.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  return (
    <m.div
      className="relative size-12"
      animate={{ y: active && !shouldReduceMotion ? -4 : 0 }}
      transition={springSoft}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <AnimatePresence>
        {active ? (
          // The link carries the name; this is the sighted hint for an icon-only tile.
          <m.span
            aria-hidden
            key="tooltip"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={shouldReduceMotion ? { duration: 0 } : { ...easeOut, duration: 0.15 }}
            className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-small font-medium text-background shadow-float"
          >
            {item.label}
          </m.span>
        ) : null}
      </AnimatePresence>
      {/* The press is on the link itself: whileTap on a wrapper div would make Motion give it a tab stop. */}
      <MotionLink
        to={item.to}
        whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
        transition={springSoft}
        activeOptions={{ exact: true }}
        aria-label={item.label}
        // Marked as holding the current page, not as being it. Spread only then, or it would override the router's.
        {...(within ? { 'aria-current': 'true' as const } : {})}
        onFocus={onFocusItem}
        className={cn(
          'group relative flex size-full items-center justify-center rounded-full outline-none transition-[background-color,color,box-shadow] duration-150 ease-out focus-visible:ring-3 focus-visible:ring-dock-ring focus-visible:ring-offset-2 focus-visible:ring-offset-dock motion-reduce:transition-none [&_svg]:size-5',
          item.primary
            ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
            : 'text-dock-foreground aria-[current]:bg-dock-foreground aria-[current]:text-dock',
          // The glow: the dock-hover pill with a faint halo. The current page keeps its own fill.
          active && !item.primary && 'not-aria-[current]:bg-dock-hover not-aria-[current]:text-dock-hover-foreground',
          active && 'shadow-[0_0_10px_0_color-mix(in_oklab,var(--dock-hover)_45%,transparent)]',
        )}
      >
        {item.icon}
        {/* The current page also gets a dot, so it never rests on colour alone. */}
        <span
          aria-hidden
          className="absolute -bottom-1.5 left-1/2 hidden size-1 -translate-x-1/2 rounded-full bg-dock-foreground group-aria-[current]:block"
        />
      </MotionLink>
    </m.div>
  );
};
