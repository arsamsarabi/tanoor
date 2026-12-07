// One dock tile: a router link that magnifies with the pointer, with a tooltip on hover and keyboard focus.
import { Link, type LinkProps } from '@tanstack/react-router';
import { AnimatePresence, type MotionValue, m, useTransform } from 'motion/react';
import type { ReactElement, FocusEvent as ReactFocusEvent, ReactNode } from 'react';
import { easeOut } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { BASE_SIZE, centreAt, type DockField, scaleAt } from './field';

const TOOLTIP_HIDDEN_SCALE = 0.94;

export interface DockItem {
  icon: ReactNode;
  id: string;
  label: string;
  /** The view's main action: drawn on `primary`. */
  primary?: boolean;
  to: LinkProps['to'];
}

export interface DockIconProps {
  fieldRef: { current: DockField };
  index: number;
  influence: MotionValue<number>;
  isTooltipInstant: boolean;
  item: DockItem;
  onFocusItem: (event: ReactFocusEvent<HTMLAnchorElement>) => void;
  onPointerEnter: () => void;
  pointer: MotionValue<number>;
  /** Tiles run from the inline-start edge: right to left in RTL. */
  rtl: boolean;
  shouldReduceMotion: boolean;
  showTooltip: boolean;
}

export const DockIcon = ({
  fieldRef,
  index,
  influence,
  isTooltipInstant,
  item,
  onFocusItem,
  onPointerEnter,
  pointer,
  rtl,
  shouldReduceMotion,
  showTooltip,
}: DockIconProps): ReactElement => {
  const offset = useTransform([pointer, influence], (latest: number[]) => {
    const field: DockField = { ...fieldRef.current, influence: latest[1] ?? 0, pointer: latest[0] ?? 0 };
    const along = centreAt(index, field) - BASE_SIZE / 2;
    return rtl ? -along : along;
  });

  const scale = useTransform([pointer, influence], (latest: number[]) =>
    scaleAt(index, { ...fieldRef.current, influence: latest[1] ?? 0, pointer: latest[0] ?? 0 }),
  );

  /** Ride above the magnified tile instead of overlapping it. */
  const tooltipShift = useTransform(scale, (value) => -(value - 1) * BASE_SIZE);

  return (
    <m.div
      className="absolute start-0 bottom-0"
      onPointerEnter={onPointerEnter}
      style={{ height: BASE_SIZE, width: BASE_SIZE, x: offset }}
    >
      <AnimatePresence>
        {showTooltip ? (
          // The link carries the name; this is the sighted hint for an icon-only tile.
          <m.span
            aria-hidden
            animate={{ opacity: 1, scale: 1 }}
            className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2.5 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-small font-medium text-background shadow-float"
            exit={{ opacity: 0, scale: TOOLTIP_HIDDEN_SCALE }}
            initial={{ opacity: 0, scale: TOOLTIP_HIDDEN_SCALE }}
            key="tooltip"
            style={{ originY: 1, x: '-50%', y: tooltipShift }}
            transition={shouldReduceMotion || isTooltipInstant ? { duration: 0 } : easeOut}
          >
            {item.label}
          </m.span>
        ) : null}
      </AnimatePresence>

      <m.div className="size-full" style={{ scale, transformOrigin: 'bottom center' }}>
        <Link
          to={item.to}
          activeOptions={{ exact: true }}
          aria-label={item.label}
          onFocus={onFocusItem}
          className={cn(
            'group relative flex size-full items-center justify-center rounded-full outline-none transition-transform duration-150 ease-out focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-dock active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 [&_svg]:size-5',
            item.primary
              ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
              : 'text-dock-foreground aria-[current=page]:bg-dock-foreground aria-[current=page]:text-dock',
          )}
        >
          {item.icon}
          {/* The current page also gets a dot, so it never rests on colour alone. */}
          <span
            aria-hidden
            className="absolute -bottom-1.5 left-1/2 hidden size-1 -translate-x-1/2 rounded-full bg-dock-foreground group-aria-[current=page]:block"
          />
        </Link>
      </m.div>
    </m.div>
  );
};
