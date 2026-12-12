import { IconArrowLeft, IconArrowRight, IconCheck } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

const BIG = 'h-14 min-w-14 flex-1 gap-2 px-4 text-body font-semibold md:max-w-56 md:flex-none';

/** Previous, where you are, and Next (Finish on the last step). Moving replaces the history entry, so Back leaves cooking. */
export function CookingNav({
  recipeId,
  step,
  total,
}: {
  readonly recipeId: string;
  readonly step: number;
  readonly total: number;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('cooking.stepNav')}
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:px-8"
    >
      {step > 1 ? (
        <Button asChild variant="outline" className={BIG}>
          <Link to="/recipes/$recipeId/cook" params={{ recipeId }} search={{ step: step - 1 }} replace>
            <IconArrowLeft aria-hidden className="rtl:-scale-x-100" />
            {t('cooking.previous')}
          </Link>
        </Button>
      ) : (
        <Button type="button" variant="outline" className={BIG} disabled>
          <IconArrowLeft aria-hidden className="rtl:-scale-x-100" />
          {t('cooking.previous')}
        </Button>
      )}
      <p className="text-center text-body font-semibold tabular-nums">{t('cooking.progress', { n: step, total })}</p>
      {step < total ? (
        <Button asChild className={BIG}>
          <Link to="/recipes/$recipeId/cook" params={{ recipeId }} search={{ step: step + 1 }} replace>
            {t('cooking.next')}
            <IconArrowRight aria-hidden className="rtl:-scale-x-100" />
          </Link>
        </Button>
      ) : (
        <Button asChild className={BIG}>
          <Link to="/recipes/$recipeId" params={{ recipeId }}>
            <IconCheck aria-hidden />
            {t('cooking.finish')}
          </Link>
        </Button>
      )}
    </nav>
  );
}
