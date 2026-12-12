import type { ReactElement } from 'react';
import hat1Tile480 from '@/assets/images/placeholders/chef-hat-1-tile-480.webp';
import hat1Tile960 from '@/assets/images/placeholders/chef-hat-1-tile-960.webp';
import hat1Wide800 from '@/assets/images/placeholders/chef-hat-1-wide-800.webp';
import hat1Wide1600 from '@/assets/images/placeholders/chef-hat-1-wide-1600.webp';
import hat2Tile480 from '@/assets/images/placeholders/chef-hat-2-tile-480.webp';
import hat2Tile960 from '@/assets/images/placeholders/chef-hat-2-tile-960.webp';
import hat2Wide800 from '@/assets/images/placeholders/chef-hat-2-wide-800.webp';
import hat2Wide1600 from '@/assets/images/placeholders/chef-hat-2-wide-1600.webp';
import { cn } from '@/lib/utils';
import { placeholderIndex } from '@/services';

// Each picture in two crops: `tile` (4:3, the card) and `wide` (the whole 16:9 banner, the recipe page).
const PICTURES = [
  { tile: [hat1Tile480, hat1Tile960], wide: [hat1Wide800, hat1Wide1600] },
  { tile: [hat2Tile480, hat2Tile960], wide: [hat2Wide800, hat2Wide1600] },
] as const;
const WIDTHS = { tile: [480, 960], wide: [800, 1600] } as const;

export interface RecipePlaceholderProps {
  /** The recipe's name: its card, page and editor preview show the same picture. */
  readonly seed: string;
  readonly shape: 'tile' | 'wide';
  readonly sizes: string;
  readonly className?: string;
}

/** A watercolour stand-in for a recipe with no cover. Decorative: the recipe's name says what it is. */
export function RecipePlaceholder({ seed, shape, sizes, className }: RecipePlaceholderProps): ReactElement {
  const files = PICTURES[placeholderIndex(seed, PICTURES.length)]?.[shape] ?? PICTURES[0][shape];
  const [small, large] = files;
  return (
    <img
      src={large}
      srcSet={`${small} ${WIDTHS[shape][0]}w, ${large} ${WIDTHS[shape][1]}w`}
      sizes={sizes}
      alt=""
      aria-hidden="true"
      data-placeholder
      loading="lazy"
      decoding="async"
      // The watercolours are bright; dimmed and muted on dark palettes so they don't glare.
      className={cn('object-cover dark:brightness-[.6] dark:saturate-75', className)}
    />
  );
}
