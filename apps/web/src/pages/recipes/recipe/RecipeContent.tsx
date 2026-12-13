import type { Schemas } from '@tanoor/api-client';
import { lineText, totalTime } from '@tanoor/core/recipes';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Photo, RecipePlaceholder } from '@/components';
import { Amount } from '@/components/amount';
import { AnimatedListItem } from '@/components/smoothui/animated-list';
import { type RecipeInput, useMeasurement } from '@/hooks';
import { duration } from '@/lib/duration';
import { amountOf, firstNumbers, shownLine } from '@/services';
import { RecipeGallery } from './RecipeGallery';

type Line = Schemas['IngredientAlternative'];
type Ingredient = Schemas['IngredientItem'];

const SECTION = 'font-heading text-section';
const GROUP = 'text-group';
const HERO = '-mx-4 h-64 w-[calc(100%+2rem)] max-w-none object-cover md:mx-0 md:h-96 md:w-full md:rounded-xl';
const HERO_SIZES = '(min-width: 1200px) 1136px, 100vw';

/** Amount and unit bold, the name muted, the preparation italic and muted (docs/design/guide.md, Type). */
function IngredientLine({
  item,
  index,
  animate,
  flagged,
}: {
  /** Kept as written by an import and not yet checked. */
  readonly flagged: boolean;
  readonly item: Ingredient;
  readonly index: number;
  readonly animate: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const system = useMeasurement();
  const shown = shownLine(item, system);
  const amount = amountOf(shown.line);
  return (
    <AnimatedListItem index={index} animate={animate} className="py-2.5">
      {amount ? (
        <span className="font-semibold text-foreground tabular-nums">
          <Amount text={amount} authored={shown.authored} />{' '}
        </span>
      ) : null}
      <span className="text-muted-foreground">{item.name}</span>
      {item.preparation ? <span className="text-muted-foreground italic">, {item.preparation}</span> : null}
      {item.alternatives.map((a: Line, i: number) => {
        const alt = shownLine(a, system);
        return (
          // Alternatives have no id; their order is their identity.
          <span key={i} className="text-muted-foreground">
            {' '}
            {t('recipes.view.or')} <Amount text={lineText(alt.line)} authored={alt.authored} />
          </span>
        );
      })}
      {item.optional ? <span className="text-muted-foreground italic"> {t('recipes.view.optional')}</span> : null}
      {flagged ? (
        <span className="block text-small font-semibold text-foreground">{t('imports.review.asWritten')}</span>
      ) : null}
    </AnimatedListItem>
  );
}

/** The info row: each value over its label-caps caption, with hairlines between; two by two on phones. */
function InfoRow({ facts }: { readonly facts: readonly (readonly [string, string])[] }): ReactElement {
  return (
    <dl className="grid grid-cols-2 gap-y-4 border-t pt-5 sm:flex">
      {facts.map(([term, value]: readonly [string, string]) => (
        <div
          key={term}
          className="flex flex-col-reverse gap-1 px-4 max-sm:odd:ps-0 max-sm:even:border-s sm:border-s sm:px-6 sm:first:border-s-0 sm:first:ps-0"
        >
          <dt className="text-label text-muted-foreground uppercase">{term}</dt>
          <dd className="text-body font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface RecipeContentProps {
  readonly recipe: RecipeInput;
  /** `p` where the page already has its own h1, such as a history snapshot. */
  readonly titleAs?: 'h1' | 'p';
  /** Byline and credits, shown in the title card under the description. */
  readonly byline?: ReactNode;
  /** Closes the title card; read-only views leave it out. */
  readonly actions?: ReactNode;
  /** Beside the Ingredients heading: the converter, on the recipe page. */
  readonly ingredientsAction?: ReactNode;
  /** False where the recipe changes as you watch (the editor's preview), so lines don't enter again. */
  readonly animate?: boolean;
  /** Ingredient ids to mark as kept as written. */
  readonly flagged?: readonly string[];
}

/** A whole recipe, read-only: the band and title card, then ingredients, method, labels and notes. */
export function RecipeContent({
  recipe,
  titleAs: Title = 'h1',
  byline,
  actions,
  ingredientsAction,
  animate = true,
  flagged = [],
}: RecipeContentProps): ReactElement {
  const { t } = useTranslation();
  const total = totalTime(recipe);
  const facts = (
    [
      [recipe.recipeYield?.unitText || t('recipes.view.makes'), recipe.recipeYield && String(recipe.recipeYield.value)],
      [t('recipes.view.prepTime'), recipe.prepTime && duration(recipe.prepTime, t)],
      [t('recipes.view.cookTime'), recipe.cookTime && duration(recipe.cookTime, t)],
      [t('recipes.view.totalTime'), total && duration(total, t)],
    ] as const
  ).filter((f): f is readonly [string, string] => Boolean(f[1]));
  const kind = [recipe.recipeCuisine, recipe.difficulty && t(`recipes.difficulty.${recipe.difficulty}`)]
    .filter(Boolean)
    .join(' · ');
  const ingredientStarts = firstNumbers(recipe.recipeIngredient.map((s) => s.items.length));
  const stepStarts = firstNumbers(recipe.recipeInstructions.map((s) => s.itemListElement.length));
  const labelled = recipe.suitableForDiet.length > 0 || recipe.allergens.length > 0;

  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-col gap-6">
        {/* The hero band: the cover photo, or a watercolour placeholder without one (or while it can't load). */}
        {recipe.image ? (
          <Photo
            id={recipe.image}
            alt={t('photos.alt.cover', { name: recipe.name })}
            sizes={HERO_SIZES}
            eager
            className={HERO}
            fallback={<RecipePlaceholder seed={recipe.name} shape="wide" sizes={HERO_SIZES} className={HERO} />}
          />
        ) : (
          <RecipePlaceholder seed={recipe.name} shape="wide" sizes={HERO_SIZES} className={HERO} />
        )}
        <div className="relative -mt-18 flex flex-col gap-4 rounded-xl bg-card p-5 shadow-float md:mx-6 md:p-8">
          {recipe.suitableForDiet.length ? (
            <ul className="flex flex-wrap gap-2">
              {recipe.suitableForDiet.map((d) => (
                <li key={d} className="rounded-full bg-muted px-3 py-1 text-small">
                  {t(`recipes.diets.${d}`)}
                </li>
              ))}
            </ul>
          ) : null}
          <Title className="font-heading text-display break-words md:text-display-md">{recipe.name}</Title>
          {recipe.description ? <p className="max-w-[72ch] whitespace-pre-line">{recipe.description}</p> : null}
          {kind || byline ? (
            <div className="flex flex-col gap-1 text-small text-muted-foreground">
              {kind ? <p>{kind}</p> : null}
              {byline}
            </div>
          ) : null}
          {facts.length ? <InfoRow facts={facts} /> : null}
          {actions}
        </div>
      </div>

      <div className="grid items-start gap-12 md:grid-cols-[1fr_1.6fr] md:gap-10">
        {/* Sticky beside the method, and scrollable when longer than the screen less the dock. Trade-off: tabIndex
            makes it a tab stop even when it doesn't scroll, but Safari doesn't make scrollers focusable natively,
            so without it a keyboard user couldn't reach ingredients past the fold. */}
        <section
          aria-labelledby="ingredients"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard.
          tabIndex={0}
          className="flex flex-col gap-4 rounded-xl bg-muted p-5 outline-none focus-visible:ring-3 focus-visible:ring-ring md:sticky md:top-[var(--sticky-top,1.5rem)] md:max-h-[calc(100dvh-var(--sticky-top,1.5rem)-6.5rem-env(safe-area-inset-bottom))] md:overflow-y-auto"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="ingredients" className={SECTION}>
              {t('recipes.view.ingredients')}
            </h2>
            {ingredientsAction}
          </div>
          {recipe.recipeIngredient.map((s, i: number) => (
            // Sections have no id; their order is their identity.
            <div key={i} className="flex flex-col gap-1">
              {s.name ? <h3 className={GROUP}>{s.name}</h3> : null}
              <ul className="flex flex-col divide-y">
                {s.items.map((item: Ingredient, j: number) => (
                  <IngredientLine
                    key={item.id}
                    item={item}
                    animate={animate}
                    flagged={flagged.includes(item.id)}
                    index={(ingredientStarts[i] ?? 1) - 1 + j}
                  />
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section aria-labelledby="method" className="flex max-w-[72ch] flex-col gap-4">
          <h2 id="method" className={SECTION}>
            {t('recipes.view.method')}
          </h2>
          {recipe.recipeInstructions.map((s, i: number) => (
            // Sections have no id; their order is their identity.
            <div key={i} className="flex flex-col gap-3">
              {s.name ? <h3 className={GROUP}>{s.name}</h3> : null}
              <ol
                start={stepStarts[i]}
                className="flex list-decimal flex-col gap-4 ps-8 text-step marker:text-muted-foreground marker:tabular-nums"
              >
                {s.itemListElement.map((step, j: number) => (
                  <AnimatedListItem
                    key={step.id}
                    index={(stepStarts[i] ?? 1) - 1 + j}
                    animate={animate}
                    className="ps-1"
                  >
                    {step.text}
                    {step.image ? (
                      <Photo
                        id={step.image}
                        alt={t('photos.alt.step', { n: (stepStarts[i] ?? 1) + j, name: recipe.name })}
                        sizes="(min-width: 768px) 28rem, 100vw"
                        className="mt-3 aspect-[4/3] w-full max-w-md rounded-xl object-cover"
                      />
                    ) : null}
                  </AnimatedListItem>
                ))}
              </ol>
            </div>
          ))}
        </section>
      </div>

      <div className="flex max-w-[72ch] flex-col gap-12">
        {recipe.gallery.length ? <RecipeGallery name={recipe.name} gallery={recipe.gallery} /> : null}
        <section aria-labelledby="labels" className="flex flex-col gap-2">
          <h2 id="labels" className={SECTION}>
            {t('recipes.view.labels')}
          </h2>
          {recipe.suitableForDiet.length ? (
            <p>
              {t('recipes.view.suitableFor', {
                list: recipe.suitableForDiet.map((d) => t(`recipes.diets.${d}`)).join(', '),
              })}
            </p>
          ) : null}
          {recipe.allergens.length ? (
            <p>
              {t('recipes.view.contains', {
                list: recipe.allergens.map((a) => t(`recipes.allergens.${a}`)).join(', '),
              })}
            </p>
          ) : null}
          {labelled ? null : <p>{t('recipes.view.noLabels')}</p>}
          <p className="text-small text-muted-foreground">{t('recipes.labels.disclaimer')}</p>
        </section>

        {recipe.notes ? (
          <section aria-labelledby="notes" className="flex flex-col gap-2">
            <h2 id="notes" className={SECTION}>
              {t('recipes.view.notes')}
            </h2>
            <p className="whitespace-pre-line">{recipe.notes}</p>
          </section>
        ) : null}
        {recipe.citation ? (
          <p className="text-small text-muted-foreground">{t('recipes.view.source', { source: recipe.citation })}</p>
        ) : null}
      </div>
    </div>
  );
}
