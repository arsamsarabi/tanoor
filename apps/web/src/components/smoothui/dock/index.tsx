// SmoothUI Dock (https://smoothui.dev), installed with `shadcn add @smoothui/dock` and adapted for Tanoor:
// router links with aria-current instead of plain anchors, every item a Tab stop (links in a nav, not a
// toolbar), horizontal only, our colour and motion tokens, and lift + glow on hover instead of magnification.
import { useReducedMotion } from 'motion/react';
import { type ReactElement, type FocusEvent as ReactFocusEvent, useState } from 'react';
import { useHoverCapable } from '@/components/smoothui/lib/use-hover-capable';
import { cn } from '@/lib/utils';
import { DockIcon, type DockItem } from './dock-icon';

export type { DockItem } from './dock-icon';

export interface DockProps {
  className?: string;
  items: DockItem[];
  /** The nav landmark's accessible name. */
  label: string;
}

export default function Dock({ className, items, label }: DockProps): ReactElement {
  const shouldReduceMotion = Boolean(useReducedMotion());
  // Touch screens fire pointerenter on a tap: only a real hover pointer may light a tile, so nothing sticks.
  const isHoverCapable = useHoverCapable();
  const [activeId, setActiveId] = useState<string | null>(null);
  // Keyboard focus lights a tile at once, without the lift or slide: keyboard moves are frequent and want instant state.
  const [byKeyboard, setByKeyboard] = useState(false);

  const handleFocusItem = (event: ReactFocusEvent<HTMLAnchorElement>, id: string): void => {
    // Keyboard focus only: a tap focuses the link too, which would leave the tile lit.
    if (event.currentTarget.matches(':focus-visible')) {
      setActiveId(id);
      setByKeyboard(true);
    }
  };

  const handleBlur = (event: ReactFocusEvent<HTMLElement>): void => {
    if (!event.currentTarget.contains(event.relatedTarget)) setActiveId(null);
  };

  return (
    <nav
      aria-label={label}
      className={cn(
        'pointer-events-auto relative inline-flex rounded-full border border-dock-border bg-dock p-2 shadow-float',
        className,
      )}
      onBlur={handleBlur}
    >
      <ul className="flex gap-2.5">
        {items.map((item: DockItem) => (
          <li key={item.id}>
            <DockIcon
              item={item}
              active={activeId === item.id}
              onFocusItem={(event: ReactFocusEvent<HTMLAnchorElement>): void => handleFocusItem(event, item.id)}
              onPointerEnter={(): void => {
                if (!isHoverCapable) return;
                setActiveId(item.id);
                setByKeyboard(false);
              }}
              onPointerLeave={(): void => setActiveId((id: string | null) => (id === item.id ? null : id))}
              shouldReduceMotion={shouldReduceMotion || byKeyboard}
            />
          </li>
        ))}
      </ul>
    </nav>
  );
}
