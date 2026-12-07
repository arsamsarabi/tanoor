import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';

// Small renditions of public/images/{light,dark}/logo-hat.png (1024 px): the mark is drawn at 32 or 48 px.
const srcSet = (scheme: 'light' | 'dark'): string =>
  `/images/${scheme}/logo-hat-96.png 96w, /images/${scheme}/logo-hat-192.png 192w`;

/** The chef's-hat mark in the current palette's variant: CSS picks one, so it never flashes the wrong one. */
export function Logo({ alt, className }: { readonly alt: string; readonly className?: string }): ReactElement {
  return (
    <>
      <img
        alt={alt}
        className={cn('dark:hidden', className)}
        src="/images/light/logo-hat-96.png"
        srcSet={srcSet('light')}
        sizes="48px"
      />
      <img
        alt={alt}
        className={cn('hidden dark:block', className)}
        src="/images/dark/logo-hat-96.png"
        srcSet={srcSet('dark')}
        sizes="48px"
      />
    </>
  );
}
