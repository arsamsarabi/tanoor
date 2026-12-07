// SmoothUI Dock (https://smoothui.dev), installed with `shadcn add @smoothui/dock` and adapted for Tanoor:
// router links with aria-current instead of plain anchors, every item a Tab stop (links in a nav, not a
// toolbar), horizontal only, our colour tokens and motion tokens, and no launch bounce.
import { Link, type LinkProps } from '@tanstack/react-router';
import {
  AnimatePresence,
  type MotionValue,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  type ReactElement,
  type FocusEvent as ReactFocusEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useRef,
  useState,
} from 'react';
import { useHoverCapable } from '@/components/smoothui/lib/use-hover-capable';
import { easeOut, springSoft } from '@/lib/motion';
import { cn } from '@/lib/utils';

const DEFAULT_BASE_SIZE = 48;
const DEFAULT_GAP = 10;
/** Calmer than SmoothUI's 1.55: the guide wants the dock to spring, not balloon. */
const DEFAULT_MAGNIFICATION = 1.3;
/** ~3x the item pitch, so growth tapers off across 2-3 neighbours. */
const DEFAULT_DISTANCE = 174;
const CHROME_PADDING = 8;
const HALF = 0.5;
const QUARTER = 0.25;
const POINTER_SOLVE_STEPS = 3;
const TOOLTIP_HIDDEN_SCALE = 0.94;

export interface DockItem {
  icon: ReactNode;
  id: string;
  label: string;
  /** The view's main action: drawn on `primary`. */
  primary?: boolean;
  to: LinkProps['to'];
}

export interface DockProps {
  /** Resting edge length of every tile, in px. */
  baseSize?: number;
  className?: string;
  /** Radius of cursor influence in px. Around 3x the item pitch reads best. */
  distance?: number;
  /** Resting space between tiles, in px. */
  gap?: number;
  items: DockItem[];
  /** The nav landmark's accessible name. */
  label: string;
  /** Scale of the tile directly under the cursor. */
  magnification?: number;
}

interface DockField {
  baseSize: number;
  count: number;
  distance: number;
  gap: number;
  influence: number;
  magnification: number;
  pointer: number;
}

/**
 * Raised-cosine falloff: flat near the cursor, flat at the edge of the
 * influence radius. A linear ramp is what makes a dock look like only the
 * hovered icon reacts — this curve gives the neighbours real growth and lets
 * the wave die out smoothly.
 */
const falloffAt = (delta: number, distance: number): number => {
  const spread = Math.abs(delta);
  if (spread >= distance) {
    return 0;
  }
  return (Math.cos((Math.PI * spread) / distance) + 1) * HALF;
};

/**
 * Signed integral of `falloffAt` from 0 to `delta`. Laying the row out by
 * integrating the local stretch is what makes every tile push its neighbours
 * by exactly the space its own growth needs — no overlap, no guesswork.
 */
const falloffIntegral = (delta: number, distance: number): number => {
  const sign = delta < 0 ? -1 : 1;
  const spread = Math.min(Math.abs(delta), distance);
  return sign * ((distance / (2 * Math.PI)) * Math.sin((Math.PI * spread) / distance) + spread * HALF);
};

const restingCenter = (index: number, field: DockField): number =>
  index * (field.baseSize + field.gap) + field.baseSize * HALF;

const gainOf = (field: DockField): number => field.influence * (field.magnification - 1);

const scaleAt = (index: number, field: DockField): number =>
  1 + gainOf(field) * falloffAt(restingCenter(index, field) - field.pointer, field.distance);

/** Shift that keeps the magnified row centred on its resting centre. */
const centreShift = (field: DockField): number => {
  const first = restingCenter(0, field) - field.pointer;
  const last = restingCenter(field.count - 1, field) - field.pointer;
  return (
    (falloffIntegral(first, field.distance) + falloffIntegral(last, field.distance)) * HALF +
    field.baseSize * (falloffAt(last, field.distance) - falloffAt(first, field.distance)) * QUARTER
  );
};

const centreAt = (index: number, field: DockField): number => {
  const resting = restingCenter(index, field);
  return resting + gainOf(field) * (falloffIntegral(resting - field.pointer, field.distance) - centreShift(field));
};

const rowLength = (field: DockField): number => {
  const last = Math.max(0, field.count - 1);
  const start = centreAt(0, field) - field.baseSize * scaleAt(0, field) * HALF;
  const end = centreAt(last, field) + field.baseSize * scaleAt(last, field) * HALF;
  return end - start;
};

/**
 * The cursor arrives in rendered pixels, but the layout is defined in resting
 * coordinates. `rendered = pointer - gain * centreShift(pointer)` is smooth and
 * near-identity, so a few fixed-point steps invert it well enough — and that
 * keeps the magnified peak glued to the cursor, instead of drifting the way a
 * live `getBoundingClientRect` feedback loop does.
 */
const solvePointer = (rendered: number, field: DockField): number => {
  const gain = gainOf(field);
  const probe: DockField = { ...field, pointer: rendered };
  for (let step = 0; step < POINTER_SOLVE_STEPS; step += 1) {
    probe.pointer = rendered + gain * centreShift(probe);
  }
  return probe.pointer;
};

interface DockIconProps {
  baseSize: number;
  fieldRef: { current: DockField };
  index: number;
  influence: MotionValue<number>;
  isTooltipInstant: boolean;
  item: DockItem;
  onFocusItem: () => void;
  onPointerEnter: () => void;
  pointer: MotionValue<number>;
  shouldReduceMotion: boolean;
  showTooltip: boolean;
}

// shortcut: tiles sit left to right in RTL too (the layout maths is physical); mirror the offsets when an RTL locale ships.
const DockIcon = ({
  baseSize,
  fieldRef,
  index,
  influence,
  isTooltipInstant,
  item,
  onFocusItem,
  onPointerEnter,
  pointer,
  shouldReduceMotion,
  showTooltip,
}: DockIconProps): ReactElement => {
  const offset = useTransform([pointer, influence], (latest: number[]) => {
    const field: DockField = { ...fieldRef.current, influence: latest[1] ?? 0, pointer: latest[0] ?? 0 };
    return centreAt(index, field) - field.baseSize * HALF;
  });

  const scale = useTransform([pointer, influence], (latest: number[]) =>
    scaleAt(index, { ...fieldRef.current, influence: latest[1] ?? 0, pointer: latest[0] ?? 0 }),
  );

  /** Ride above the magnified tile instead of overlapping it. */
  const tooltipShift = useTransform(scale, (value) => -(value - 1) * baseSize);

  return (
    <motion.div
      className="absolute bottom-0 left-0"
      onPointerEnter={onPointerEnter}
      style={{ height: baseSize, width: baseSize, x: offset }}
    >
      <AnimatePresence>
        {showTooltip ? (
          // The link carries the name; this is the sighted hint for an icon-only tile.
          <motion.span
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
          </motion.span>
        ) : null}
      </AnimatePresence>

      <motion.div className="size-full" style={{ scale, transformOrigin: 'bottom center' }}>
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
      </motion.div>
    </motion.div>
  );
};

export default function Dock({
  baseSize = DEFAULT_BASE_SIZE,
  className,
  distance = DEFAULT_DISTANCE,
  gap = DEFAULT_GAP,
  items,
  label,
  magnification = DEFAULT_MAGNIFICATION,
}: DockProps): ReactElement {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const isHoverCapable = useHoverCapable();
  const isMagnetic = isHoverCapable && !shouldReduceMotion;

  const count = items.length;
  const restingLength = Math.max(baseSize, count * (baseSize + gap) - gap);

  const fieldRef = useRef<DockField>({
    baseSize,
    count,
    distance,
    gap,
    influence: 0,
    magnification,
    pointer: 0,
  });
  fieldRef.current = {
    baseSize,
    count,
    distance,
    gap,
    influence: 0,
    magnification: isMagnetic ? magnification : 1,
    pointer: 0,
  };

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
    const value = event.clientX - frame.getBoundingClientRect().left;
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

  const handleFocusItem = (index: number, id: string): void => {
    setHoveredId(id);
    if (shouldReduceMotion) {
      return;
    }
    const target = restingCenter(index, fieldRef.current);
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

  const axisReserve = CHROME_PADDING + (magnification - 1) * distance * HALF;
  const crossReserve = CHROME_PADDING + baseSize * (magnification - 1);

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
      <div className="pointer-events-auto relative" ref={frameRef} style={{ height: baseSize, width: restingLength }}>
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 rounded-full border border-dock-border bg-dock shadow-float"
          style={{ height: baseSize + CHROME_PADDING * 2, width: barLength, x: '-50%', y: '-50%' }}
        />

        <ul className="absolute inset-0">
          {items.map((item, index) => (
            <li key={item.id}>
              <DockIcon
                baseSize={baseSize}
                fieldRef={fieldRef}
                index={index}
                influence={influence}
                isTooltipInstant={isTooltipInstant}
                item={item}
                onFocusItem={(): void => handleFocusItem(index, item.id)}
                onPointerEnter={(): void => handleItemPointerEnter(item.id)}
                pointer={fieldPointer}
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
