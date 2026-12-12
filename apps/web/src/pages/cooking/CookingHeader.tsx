import { IconArrowLeft, IconBulb, IconBulbOff } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useWakeLock } from '@/hooks';

/** The way out, the recipe's name (the page's h1) and whether the screen is being kept on. */
export function CookingHeader({ recipeId, name }: { readonly recipeId: string; readonly name: string }): ReactElement {
  const { t } = useTranslation();
  const awake = useWakeLock() === 'active';
  return (
    <header className="flex flex-col gap-1 border-b px-4 py-2 md:px-8">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/recipes/$recipeId"
          params={{ recipeId }}
          className="-ms-2 inline-flex h-12 items-center gap-2 rounded-lg px-2 text-body font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <IconArrowLeft aria-hidden className="size-5 rtl:-scale-x-100" />
          {t('cooking.exit')}
        </Link>
        <p className="flex items-center gap-2 text-small text-muted-foreground">
          {awake ? <IconBulb aria-hidden className="size-4" /> : <IconBulbOff aria-hidden className="size-4" />}
          {awake ? t('cooking.awake.active') : t('cooking.awake.unavailable')}
        </p>
      </div>
      <h1 className="font-heading text-title break-words">{name}</h1>
    </header>
  );
}
