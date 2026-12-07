import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';

/** The chef's-hat mark in the current palette's variant: CSS picks one, so it never flashes the wrong one. */
export function Logo({ alt, className }: { readonly alt: string; readonly className?: string }): ReactElement {
  return (
    <>
      <img alt={alt} className={cn('dark:hidden', className)} src="/images/light/logo-hat.png" />
      <img alt={alt} className={cn('hidden dark:block', className)} src="/images/dark/logo-hat.png" />
    </>
  );
}
