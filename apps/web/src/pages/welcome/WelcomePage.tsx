import { IconDownload, IconPencil } from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError, Page } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { useFinishWelcome, usePreferences } from '@/hooks';
import { FoodForm } from '@/pages/settings';

/** The Food tab's own form. It waits for the saved values: a form started empty would save over them. */
function HowYouCook(): ReactElement {
  const { t } = useTranslation();
  const prefs = usePreferences();
  if (prefs.data) return <FoodForm saved={prefs.data} />;
  if (prefs.isError) {
    return <LoadError message={t('preferences.loadError')} onRetry={() => void prefs.refetch()} />;
  }
  return (
    <ContentSkeleton>
      <SkeletonBlock className="h-40 rounded-xl" />
      <SkeletonBlock className="h-40 rounded-xl" />
    </ContentSkeleton>
  );
}

/** A short, skippable welcome for every account: how you cook, then your first recipe. */
export function WelcomePage(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const finish = useFinishWelcome();
  const [step, setStep] = useState<1 | 2>(1);
  // The button that moved us on is gone, so put focus on the new step's title.
  useEffect(() => {
    if (step === 2) document.querySelector<HTMLElement>('[data-page-title]')?.focus();
  }, [step]);
  const leave = (): void => {
    finish();
    void navigate({ to: '/' });
  };

  return (
    <Page title={t(step === 1 ? 'welcome.cook.title' : 'welcome.recipe.title')}>
      <div className="flex flex-col gap-1">
        <p className="text-small text-muted-foreground">{t('welcome.step', { n: step })}</p>
        <p>{t(step === 1 ? 'welcome.cook.intro' : 'welcome.recipe.intro')}</p>
      </div>
      {step === 1 ? (
        <>
          <HowYouCook />
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="h-11 px-6" onClick={(): void => setStep(2)}>
              {t('welcome.cook.next')}
            </Button>
            <Button type="button" variant="ghost" className="h-11 px-4" onClick={leave}>
              {t('welcome.skip')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col items-start gap-2">
            <Button asChild className="h-11 px-6">
              <Link to="/recipes/import" onClick={finish}>
                <IconDownload aria-hidden />
                {t('imports.fromLink')}
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-11 px-6">
              <Link to="/recipes/new" onClick={finish}>
                <IconPencil aria-hidden />
                {t('welcome.recipe.write')}
              </Link>
            </Button>
            <p className="text-small text-muted-foreground">{t('welcome.recipe.paste')}</p>
          </div>
          <p>{t('welcome.recipe.cooking')}</p>
          <Button type="button" variant="ghost" className="h-11 self-start! px-4" onClick={leave}>
            {t('welcome.recipe.later')}
          </Button>
        </>
      )}
    </Page>
  );
}
