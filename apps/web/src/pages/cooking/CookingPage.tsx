import type { Schemas } from '@tanoor/api-client';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { EmptyState, FormError, LoadError } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { useRecipe } from '@/hooks';
import { clampStep, flattenSteps } from '@/services';
import { AddTimerSheet } from './AddTimerSheet';
import { CookingConverter } from './CookingConverter';
import { CookingHeader } from './CookingHeader';
import { CookingIngredients } from './CookingIngredients';
import { CookingNav } from './CookingNav';
import { CookingNotes } from './CookingNotes';
import { CookingSessionProvider } from './CookingSession';
import { CookingStep } from './CookingStep';
import { CookingTimers } from './CookingTimers';
import { IngredientsSheet } from './IngredientsSheet';
import { TimerAlerts } from './TimerAlerts';

function CookingSkeleton(): ReactElement {
  return (
    <ContentSkeleton className="p-4 md:p-8">
      <SkeletonBlock className="h-8 w-2/3" />
      <SkeletonBlock className="h-8 w-24" />
      <SkeletonBlock className="h-40 w-full" />
    </ContentSkeleton>
  );
}

function Cooking({ recipe, step }: { readonly recipe: Schemas['Recipe']; readonly step: unknown }): ReactElement {
  const { t } = useTranslation();
  const steps = useMemo(() => flattenSteps(recipe.recipeInstructions), [recipe.recipeInstructions]);
  const current = steps[clampStep(step, steps.length) - 1];
  return (
    <CookingSessionProvider recipeId={recipe.id}>
      <title>{t('cooking.title', { name: recipe.name })}</title>
      <div className="flex min-h-dvh flex-col pb-32">
        <CookingHeader recipeId={recipe.id} name={recipe.name} />
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls; this groups buttons. */}
        <div role="group" aria-label={t('cooking.tools')} className="flex flex-wrap gap-2 px-4 py-3 md:px-8">
          <IngredientsSheet recipe={recipe} />
          <AddTimerSheet />
          <CookingNotes recipeId={recipe.id} />
          <CookingConverter recipe={recipe} />
        </div>
        <CookingTimers />
        <TimerAlerts />
        <main className="grid flex-1 items-start gap-8 px-4 py-4 md:px-8 lg:grid-cols-[24rem_1fr]">
          <aside
            aria-label={t('cooking.ingredients.title')}
            className="hidden rounded-xl bg-muted p-5 lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100dvh-14rem)] lg:flex-col lg:gap-3 lg:overflow-y-auto"
          >
            <h2 className="font-heading text-section">{t('cooking.ingredients.title')}</h2>
            <CookingIngredients recipe={recipe} />
          </aside>
          {current ? (
            <div className="lg:col-start-2 lg:row-start-1">
              <CookingStep step={current} recipeName={recipe.name} />
            </div>
          ) : (
            <div className="lg:col-start-2 lg:row-start-1">
              <EmptyState
                message={t('cooking.empty')}
                action={
                  <Button asChild variant="outline" className="h-12 px-6">
                    <Link to="/recipes/$recipeId" params={{ recipeId: recipe.id }}>
                      {t('cooking.exit')}
                    </Link>
                  </Button>
                }
              />
            </div>
          )}
        </main>
        {current ? <CookingNav recipeId={recipe.id} step={current.number} total={steps.length} /> : null}
      </div>
    </CookingSessionProvider>
  );
}

/** Cooking mode: a full-screen route (no header or dock), one step at a time. */
export function CookingPage({ recipeId, step }: { readonly recipeId: string; readonly step: unknown }): ReactElement {
  const { t } = useTranslation();
  const recipe = useRecipe(recipeId);
  if (recipe.data) return <Cooking recipe={recipe.data} step={step} />;
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 md:p-8">
      {recipe.error instanceof ApiError && recipe.error.status === 404 ? (
        <FormError message={t('recipes.notFound')} />
      ) : recipe.isError ? (
        <LoadError message={t('cooking.loadError')} onRetry={() => void recipe.refetch()} />
      ) : (
        <CookingSkeleton />
      )}
    </main>
  );
}
