import type { ReactElement, ReactNode } from 'react';
import { cn } from '@/lib/utils';

const WIDTHS = {
  /** Forms and lists: a reading width. */
  reading: 'max-w-2xl',
  /** The recipe page, its preview and snapshots. */
  recipe: 'max-w-5xl',
  /** Card grids. */
  grid: 'max-w-[1200px]',
} as const;

/** The signed-in page shell: the page gutter, the h1 and a 24 px gap between its blocks. */
export function Page({
  title,
  width = 'reading',
  before,
  tabs,
  className,
  children,
}: {
  /** Omit when the content brings its own h1 (the recipe page). */
  readonly title?: string;
  readonly width?: keyof typeof WIDTHS;
  /** Above the title, such as a back link. */
  readonly before?: ReactNode;
  /** Under the title: the screens that share it. */
  readonly tabs?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <main
      className={cn(
        'flex w-full flex-col gap-6 px-4 pt-8 pb-12 md:px-8',
        // Reading pages start on the header's left edge, like the grid; the recipe stays centred as a hero.
        width === 'reading'
          ? 'mx-auto max-w-[1200px] items-start *:max-w-2xl *:self-stretch'
          : cn('mx-auto', WIDTHS[width]),
        className,
      )}
    >
      {before}
      {/* Focusable by script, so a page can move focus here after content under it is removed. */}
      {title ? (
        <h1 data-page-title tabIndex={-1} className="font-heading text-title outline-none">
          {title}
        </h1>
      ) : null}
      {tabs}
      {children}
    </main>
  );
}
