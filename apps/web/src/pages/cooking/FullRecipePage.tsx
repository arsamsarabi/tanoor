import { IconArrowsMaximize, IconArrowsMinimize, IconBulb, IconChefHat, IconX } from '@tabler/icons-react';
import type { Schemas } from '@tanoor/api-client';
import { totalTime } from '@tanoor/core/recipes';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError, LoadError, Photo } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { useFullscreen, useRecipe, useWakeLock } from '@/hooks';
import { duration } from '@/lib/duration';
import { cn } from '@/lib/utils';
import { flattenSteps, type CookingStep as Step } from '@/services';
import { AddTimerSheet } from './AddTimerSheet';
import { CookingIngredients } from './CookingIngredients';
import { CookingSessionProvider } from './CookingSession';
import { CookingTimers } from './CookingTimers';
import { StepTimers } from './StepTimers';
import { TimerAlerts } from './TimerAlerts';

/** One step of the method. Its number marks it as where you are. */
function MethodStep({
  step,
  current,
  onMark,
  recipeName,
}: {
  readonly step: Step;
  readonly current: boolean;
  readonly onMark: () => void;
  readonly recipeName: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <li
      className={cn(
        'flex gap-3 rounded-xl border border-transparent p-3',
        current && 'border-border bg-card shadow-card',
      )}
    >
      <button
        type="button"
        aria-pressed={current}
        aria-label={t('kitchen.mark', { n: step.number })}
        onClick={onMark}
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-full border font-heading text-section tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring',
          current && 'border-primary bg-primary text-primary-foreground',
        )}
      >
        {step.number}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1.5">
        <p className="max-w-[60ch] text-step whitespace-pre-line xl:text-cook">{step.text}</p>
        <StepTimers step={step} />
        {step.image ? (
          <Photo
            id={step.image}
            alt={t('photos.alt.step', { n: step.number, name: recipeName })}
            sizes="(min-width: 768px) 24rem, 100vw"
            className="aspect-[4/3] w-full max-w-sm rounded-xl object-cover"
          />
        ) : null}
      </div>
    </li>
  );
}

function Spread({ recipe }: { readonly recipe: Schemas['Recipe'] }): ReactElement {
  const { t } = useTranslation();
  const steps = useMemo(() => flattenSteps(recipe.recipeInstructions), [recipe.recipeInstructions]);
  const [current, setCurrent] = useState<number | null>(null);
  const screen = useFullscreen();
  const awake = useWakeLock() === 'active';
  const total = totalTime(recipe);
  const facts = [
    recipe.recipeYield ? `${recipe.recipeYield.value} ${recipe.recipeYield.unitText ?? ''}`.trim() : null,
    total ? duration(total, t) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <CookingSessionProvider recipeId={recipe.id}>
      <title>{t('kitchen.title', { name: recipe.name })}</title>
      {/* From tablet width the screen is the frame: the bar stays put and the two panes scroll on their own. */}
      <div className="flex min-h-dvh flex-col md:h-dvh">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-3 py-2 md:px-5">
          <Button asChild variant="outline" className="size-11">
            <Link to="/recipes/$recipeId" params={{ recipeId: recipe.id }} aria-label={t('kitchen.close')}>
              <IconX aria-hidden />
            </Link>
          </Button>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="line-clamp-2 font-heading text-section break-words md:line-clamp-1">{recipe.name}</h1>
            <p className="flex items-center gap-2 text-small text-muted-foreground">
              {facts}
              {awake ? (
                <span className="flex items-center gap-1">
                  <IconBulb aria-hidden className="size-4" />
                  <span className="max-sm:sr-only">{t('cooking.awake.active')}</span>
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <AddTimerSheet />
            <Button asChild variant="outline" className="h-12 gap-2 px-4">
              <Link
                to="/recipes/$recipeId/cook"
                params={{ recipeId: recipe.id }}
                search={{ step: current ?? undefined }}
              >
                <IconChefHat aria-hidden />
                {t('kitchen.stepByStep')}
              </Link>
            </Button>
            {screen.supported ? (
              <Button
                type="button"
                variant="outline"
                className="size-12"
                aria-label={t(screen.on ? 'kitchen.leaveScreen' : 'kitchen.fillScreen')}
                title={t(screen.on ? 'kitchen.leaveScreen' : 'kitchen.fillScreen')}
                onClick={screen.toggle}
              >
                {screen.on ? <IconArrowsMinimize aria-hidden /> : <IconArrowsMaximize aria-hidden />}
              </Button>
            ) : null}
          </div>
        </header>
        <div className="max-h-[40dvh] overflow-y-auto py-2 empty:hidden">
          <CookingTimers />
        </div>
        <TimerAlerts />
        <main className="grid min-h-0 flex-1 md:grid-cols-[minmax(17rem,30%)_1fr] md:grid-rows-1 xl:grid-cols-[minmax(20rem,26%)_1fr]">
          <section
            aria-labelledby="kitchen-ingredients"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard.
            tabIndex={0}
            className="flex flex-col gap-3 bg-muted p-4 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset md:overflow-y-auto md:p-5"
          >
            {recipe.image ? (
              // Never taller than 40% of the screen, so the list starts in view.
              <Photo
                id={recipe.image}
                alt={t('photos.alt.cover', { name: recipe.name })}
                sizes="(min-width: 768px) 30vw, 100vw"
                eager
                className="aspect-square w-full max-w-[40dvh] shrink-0 self-center rounded-xl object-cover"
              />
            ) : null}
            <h2 id="kitchen-ingredients" className="font-heading text-section">
              {t('recipes.view.ingredients')}
            </h2>
            <CookingIngredients recipe={recipe} />
          </section>
          <section
            aria-labelledby="kitchen-method"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard.
            tabIndex={0}
            className="flex flex-col gap-3 p-2 pb-8 outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset md:overflow-y-auto md:p-4"
          >
            <h2 id="kitchen-method" className="px-3 font-heading text-section">
              {t('recipes.view.method')}
            </h2>
            {steps.length ? (
              // Very wide screens take two columns, read across: the numbers keep the order plain.
              <ol className="grid content-start items-start gap-x-4 gap-y-1 2xl:grid-cols-2">
                {steps.map((step: Step, i: number) => (
                  <MethodStepWithSection
                    key={step.id}
                    heading={step.section && step.section !== steps[i - 1]?.section ? step.section : null}
                    step={step}
                    current={current === step.number}
                    onMark={(): void => setCurrent(current === step.number ? null : step.number)}
                    recipeName={recipe.name}
                  />
                ))}
              </ol>
            ) : (
              <p className="px-3">{t('cooking.empty')}</p>
            )}
            {recipe.notes ? (
              <div className="flex max-w-[60ch] flex-col gap-1 px-3 pt-4">
                <h3 className="text-group text-muted-foreground">{t('recipes.view.notes')}</h3>
                <p className="whitespace-pre-line">{recipe.notes}</p>
              </div>
            ) : null}
          </section>
        </main>
      </div>
    </CookingSessionProvider>
  );
}

/** A step, led by its section's name where a new section starts. */
function MethodStepWithSection({
  heading,
  ...props
}: Parameters<typeof MethodStep>[0] & { readonly heading: string | null }): ReactElement {
  return (
    <>
      {heading ? (
        <li className="col-span-full list-none px-3 pt-3 text-group text-muted-foreground">{heading}</li>
      ) : null}
      <MethodStep {...props} />
    </>
  );
}

/** The whole recipe on one screen, for a tablet or laptop on the counter: no header, no dock. */
export function FullRecipePage({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const recipe = useRecipe(recipeId);
  if (recipe.data) return <Spread recipe={recipe.data} />;
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 md:p-8">
      {recipe.error instanceof ApiError && recipe.error.status === 404 ? (
        <FormError message={t('recipes.notFound')} />
      ) : recipe.isError ? (
        <LoadError message={t('cooking.loadError')} onRetry={() => void recipe.refetch()} />
      ) : (
        <ContentSkeleton>
          <SkeletonBlock className="h-12 w-2/3" />
          <SkeletonBlock className="h-64 w-full" />
        </ContentSkeleton>
      )}
    </main>
  );
}
