// SmoothUI Dock (https://smoothui.dev), installed with `shadcn add @smoothui/dock` and adapted for Tanoor:
// router links with aria-current instead of plain anchors, every item a Tab stop (links in a nav, not a
// toolbar), horizontal only, our colour tokens and motion tokens, and no launch bounce.
import { m, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { Direction } from 'radix-ui';
import {
  type ReactElement,
  type FocusEvent as ReactFocusEvent,
  type PointerEvent as ReactPointerEvent,
  useRef,
  useState,
} from 'react';
import { useHoverCapable } from '@/components/smoothui/lib/use-hover-capable';
import { springSoft } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { DockIcon, type DockItem } from './dock-icon';
import {
  BASE_SIZE,
  CHROME_PADDING,
  DISTANCE,
  type DockField,
  MAGNIFICATION,
  pointerAlong,
  restingCenter,
  restingLength,
  rowLength,
  solvePointer,
} from './field';

export type { DockItem } from './dock-icon';

export interface DockProps {
  className?: string;
  items: DockItem[];
  /** The nav landmark's accessible name. */
  label: string;
}

export default function Dock({ className, items, label }: DockProps): ReactElement {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const isHoverCapable = useHoverCapable();
  const isMagnetic = isHoverCapable && !shouldReduceMotion;
  const rtl = Direction.useDirection() === 'rtl';

  const count = items.length;
  const field: DockField = { count, influence: 0, magnification: isMagnetic ? MAGNIFICATION : 1, pointer: 0 };
  const fieldRef = useRef(field);
  fieldRef.current = field;

  const frameRef = useRef<HTMLDivElement | null>(null);
  const isTrackingRef = useRef(false);
  const hasOpenTooltipRef = useRef(false);

  const rawPointer = useMotionValue(0);
  const rawInfluence = useMotionValue(0);
  const smoothPointer = useSpring(rawPointer, springSoft);
  const influence = useSpring(rawInfluence, springSoft);

  const fieldPointer = useTransform([smoothPointer, influence], (latest: number[]) =>
    solvePointer(latest[0] ?? 0, { ...fieldRef.current, influence: latest[1] ?? 0 }),
  );

  /** The bar hugs the magnified row, so it widens with it and never jumps. */
  const barLength = useTransform(
    [fieldPointer, influence],
    (latest: number[]) =>
      rowLength({ ...fieldRef.current, influence: latest[1] ?? 0, pointer: latest[0] ?? 0 }) + CHROME_PADDING * 2,
  );

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [isTooltipInstant, setIsTooltipInstant] = useState(false);

  const releasePointer = (): void => {
    isTrackingRef.current = false;
    rawInfluence.set(0);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>): void => {
    const frame = frameRef.current;
    if (!(isMagnetic && frame)) {
      return;
    }
    const value = pointerAlong(event.clientX, frame.getBoundingClientRect(), rtl);
    if (!isTrackingRef.current) {
      rawPointer.jump(value);
      smoothPointer.jump(value);
      isTrackingRef.current = true;
    }
    rawPointer.set(value);
    rawInfluence.set(1);
  };

  const handlePointerLeave = (): void => {
    releasePointer();
    setHoveredId(null);
    setIsTooltipInstant(false);
    hasOpenTooltipRef.current = false;
  };

  const handleItemPointerEnter = (id: string): void => {
    if (!isHoverCapable) {
      return;
    }
    setIsTooltipInstant(hasOpenTooltipRef.current);
    hasOpenTooltipRef.current = true;
    setHoveredId(id);
  };

  const handleFocusItem = (event: ReactFocusEvent<HTMLAnchorElement>, index: number, id: string): void => {
    // Keyboard focus only: a tap focuses the link after pointerleave, which would leave the tooltip stuck.
    if (!event.currentTarget.matches(':focus-visible')) {
      return;
    }
    setHoveredId(id);
    if (shouldReduceMotion) {
      return;
    }
    const target = restingCenter(index);
    rawPointer.jump(target);
    smoothPointer.jump(target);
    isTrackingRef.current = true;
    rawInfluence.set(1);
  };

  const handleBlur = (event: ReactFocusEvent<HTMLElement>): void => {
    if (event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    setHoveredId(null);
    releasePointer();
  };

  const axisReserve = CHROME_PADDING + (MAGNIFICATION - 1) * DISTANCE * 0.5;
  const crossReserve = CHROME_PADDING + BASE_SIZE * (MAGNIFICATION - 1);

  return (
    // The padding reserves room for magnified tiles; it lets clicks through to the page below.
    <nav
      aria-label={label}
      className={cn('pointer-events-none relative inline-flex', className)}
      onBlur={handleBlur}
      onPointerLeave={handlePointerLeave}
      onPointerMove={handlePointerMove}
      style={{
        paddingBottom: CHROME_PADDING,
        paddingLeft: axisReserve,
        paddingRight: axisReserve,
        paddingTop: crossReserve,
      }}
    >
      {/* Fixed resting-size frame — the stable coordinate space the cursor is
          measured against, so no layout in here can ever jump. */}
      <div
        className="pointer-events-auto relative"
        ref={frameRef}
        style={{ height: BASE_SIZE, width: restingLength(count) }}
      >
        <m.div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 rounded-full border border-dock-border bg-dock shadow-float"
          style={{ height: BASE_SIZE + CHROME_PADDING * 2, width: barLength, x: '-50%', y: '-50%' }}
        />

        <ul className="absolute inset-0">
          {items.map((item, index) => (
            <li key={item.id}>
              <DockIcon
                fieldRef={fieldRef}
                index={index}
                influence={influence}
                isTooltipInstant={isTooltipInstant}
                item={item}
                onFocusItem={(event: ReactFocusEvent<HTMLAnchorElement>): void =>
                  handleFocusItem(event, index, item.id)
                }
                onPointerEnter={(): void => handleItemPointerEnter(item.id)}
                pointer={fieldPointer}
                rtl={rtl}
                shouldReduceMotion={shouldReduceMotion}
                showTooltip={hoveredId === item.id}
              />
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
