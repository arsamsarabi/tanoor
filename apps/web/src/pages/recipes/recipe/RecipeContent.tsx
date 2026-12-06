import type { Schemas } from '@tanoor/api-client';
import { durationMinutes, formatQuantity, totalTime } from '@tanoor/core/recipes';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { RecipeInput } from '@/hooks';

type Line = Schemas['IngredientAlternative'];
type Ingredient = Schemas['IngredientItem'];
type TFn = ReturnType<typeof useTranslation>['t'];

/** "1 h 30 min" from an ISO 8601 duration; days count as hours. */
function duration(iso: string, t: TFn): string {
  const total = durationMinutes(iso) ?? 0;
  const [h, m] = [Math.floor(total / 60), total % 60];
  return [h ? t('recipes.time.hours', { count: h }) : '', m || !h ? t('recipes.time.minutes', { count: m }) : '']
    .filter(Boolean)
    .join(' ');
}

const lineText = (l: Line): string =>
  [l.quantity && formatQuantity(l.quantity), l.unitText, l.name].filter(Boolean).join(' ') +
  (l.preparation ? `, ${l.preparation}` : '');

function IngredientLine({ item }: { readonly item: Ingredient }): ReactElement {
  const { t } = useTranslation();
  return (
    <li>
      {lineText(item)}
      {item.alternatives.map((a: Line, i: number) => (
        // Alternatives have no id; their order is their identity.
        <span key={i}> {t('recipes.view.or', { line: lineText(a) })}</span>
      ))}
      {item.optional ? <span className="text-muted-foreground"> {t('recipes.view.optional')}</span> : null}
    </li>
  );
}

/** Times, amounts, ingredients, method, labels and notes of a recipe. */
export function RecipeContent({ recipe }: { readonly recipe: RecipeInput }): ReactElement {
  const { t } = useTranslation();
  const total = totalTime(recipe);
  const facts = (
    [
      [t('recipes.view.makes'), recipe.recipeYield && `${recipe.recipeYield.value} ${recipe.recipeYield.unitText}`],
      [t('recipes.view.prepTime'), recipe.prepTime && duration(recipe.prepTime, t)],
      [t('recipes.view.cookTime'), recipe.cookTime && duration(recipe.cookTime, t)],
      [t('recipes.view.totalTime'), total && duration(total, t)],
      [t('recipes.view.cuisine'), recipe.recipeCuisine],
      [t('recipes.view.difficulty'), recipe.difficulty && t(`recipes.difficulty.${recipe.difficulty}`)],
    ] as const
  ).filter((f): f is readonly [string, string] => Boolean(f[1]));
  const stepStarts = recipe.recipeInstructions.map((_, i: number): number =>
    recipe.recipeInstructions.slice(0, i).reduce((n: number, s) => n + s.itemListElement.length, 1),
  );
  const labelled = recipe.suitableForDiet.length > 0 || recipe.allergens.length > 0;

  return (
    <div className="flex flex-col gap-8">
      {facts.length ? (
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {facts.map(([term, value]: readonly [string, string]) => (
            <div key={term}>
              <dt className="text-sm text-muted-foreground">{term}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <section aria-labelledby="ingredients" className="flex flex-col gap-3">
        <h2 id="ingredients" className="font-heading text-xl font-semibold">
          {t('recipes.view.ingredients')}
        </h2>
        {recipe.recipeIngredient.map((s, i: number) => (
          // Sections have no id; their order is their identity.
          <div key={i} className="flex flex-col gap-2">
            {s.name ? <h3 className="font-heading font-semibold">{s.name}</h3> : null}
            <ul className="flex list-disc flex-col gap-1 ps-6">
              {s.items.map((item: Ingredient) => (
                <IngredientLine key={item.id} item={item} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="method" className="flex flex-col gap-3">
        <h2 id="method" className="font-heading text-xl font-semibold">
          {t('recipes.view.method')}
        </h2>
        {recipe.recipeInstructions.map((s, i: number) => (
          // Sections have no id; their order is their identity.
          <div key={i} className="flex flex-col gap-2">
            {s.name ? <h3 className="font-heading font-semibold">{s.name}</h3> : null}
            <ol start={stepStarts[i]} className="flex list-decimal flex-col gap-2 ps-6">
              {s.itemListElement.map((step) => (
                <li key={step.id}>{step.text}</li>
              ))}
            </ol>
          </div>
        ))}
      </section>

      <section aria-labelledby="labels" className="flex flex-col gap-2">
        <h2 id="labels" className="font-heading text-xl font-semibold">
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
            {t('recipes.view.contains', { list: recipe.allergens.map((a) => t(`recipes.allergens.${a}`)).join(', ') })}
          </p>
        ) : null}
        {labelled ? null : <p>{t('recipes.view.noLabels')}</p>}
        <p className="text-sm text-muted-foreground">{t('recipes.labels.disclaimer')}</p>
      </section>

      {recipe.notes ? (
        <section aria-labelledby="notes" className="flex flex-col gap-2">
          <h2 id="notes" className="font-heading text-xl font-semibold">
            {t('recipes.view.notes')}
          </h2>
          <p className="whitespace-pre-line">{recipe.notes}</p>
        </section>
      ) : null}
      {recipe.citation ? (
        <p className="text-sm text-muted-foreground">{t('recipes.view.source', { source: recipe.citation })}</p>
      ) : null}
    </div>
  );
}
