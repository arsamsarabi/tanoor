import { IconMinus, IconPlus } from '@tabler/icons-react';
import type { Schemas } from '@tanoor/api-client';
import { formatQuantity, lineText, scaleQuantity } from '@tanoor/core/recipes';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { servingsOf, steppedFactor } from '@/services';
import { useCookingSession } from './CookingSession';

type Recipe = Schemas['Recipe'];
type Item = Recipe['recipeIngredient'][number]['items'][number];
type Line = Schemas['IngredientAlternative'];

/** Scaled amounts for display only; the recipe itself is never changed. */
function ItemLine({ item, factor }: { readonly item: Item; readonly factor: number }): ReactElement {
  const { t } = useTranslation();
  const scale = (l: Line): Line => ({ ...l, quantity: l.quantity && scaleQuantity(l.quantity, factor) });
  const amount = [item.quantity && formatQuantity(scaleQuantity(item.quantity, factor)), item.unitText]
    .filter(Boolean)
    .join(' ');
  return (
    <span>
      {amount ? <span className="font-semibold tabular-nums">{amount} </span> : null}
      <span>{item.name}</span>
      {item.preparation ? <span className="italic">, {item.preparation}</span> : null}
      {item.alternatives.map((a: Line, i: number) => (
        // Alternatives have no id; their order is their identity.
        <span key={i}> {t('recipes.view.or', { line: lineText(scale(a)) })}</span>
      ))}
      {item.optional ? <span className="italic"> {t('recipes.view.optional')}</span> : null}
    </span>
  );
}

function ScaleControl({ recipeYield }: { readonly recipeYield: Recipe['recipeYield'] }): ReactElement {
  const { t } = useTranslation();
  const yieldValue = recipeYield?.value ?? null;
  const unit = recipeYield?.unitText || t('cooking.ingredients.defaultUnit');
  const { session, dispatch, announce } = useCookingSession();
  const servings = servingsOf(session.factor, yieldValue);
  const shown =
    servings === null
      ? t('cooking.ingredients.multiplier', { n: session.factor })
      : t('cooking.ingredients.servings', { count: servings, unit });
  const set = (factor: number): void => {
    dispatch({ type: 'setFactor', factor });
    const next = servingsOf(factor, yieldValue);
    announce(
      factor === 1
        ? t('cooking.ingredients.resetDone')
        : next === null
          ? t('cooking.ingredients.scaledMultiplier', { n: factor })
          : t('cooking.ingredients.scaledServings', { count: next, unit }),
    );
  };
  const step = (dir: 1 | -1): void => set(steppedFactor(session.factor, yieldValue, dir));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="size-12"
          aria-label={t('cooking.ingredients.less')}
          onClick={() => step(-1)}
        >
          <IconMinus aria-hidden />
        </Button>
        <p className="min-w-28 flex-1 text-center text-body font-semibold tabular-nums">{shown}</p>
        <Button
          type="button"
          variant="outline"
          className="size-12"
          aria-label={t('cooking.ingredients.more')}
          onClick={() => step(1)}
        >
          <IconPlus aria-hidden />
        </Button>
      </div>
      {session.factor !== 1 ? (
        <>
          <Button type="button" variant="ghost" className="h-11 self-start px-3" onClick={() => set(1)}>
            {t('cooking.ingredients.reset')}
          </Button>
          <p className="text-small text-muted-foreground">{t('cooking.ingredients.scaledNote')}</p>
        </>
      ) : null}
    </div>
  );
}

/** The whole ingredient list, scaled, with a checkbox on each line (kept for the session). */
export function CookingIngredients({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const { session, dispatch } = useCookingSession();
  const empty = recipe.recipeIngredient.every((s) => s.items.length === 0);
  return (
    <div className="flex flex-col gap-4">
      <ScaleControl recipeYield={recipe.recipeYield} />
      {empty ? <p>{t('cooking.ingredients.empty')}</p> : null}
      {recipe.recipeIngredient.map((s, i: number) => (
        // Sections have no id; their order is their identity.
        <div key={i} className="flex flex-col">
          {s.name ? <h3 className="text-group text-muted-foreground">{s.name}</h3> : null}
          <ul className="flex flex-col divide-y">
            {s.items.map((item: Item) => {
              const checked = session.checked.includes(item.id);
              return (
                <li key={item.id}>
                  {/* biome-ignore lint/a11y/noLabelWithoutControl: the Radix checkbox is the label's control. */}
                  <label
                    className={cn(
                      'flex min-h-12 cursor-pointer items-start gap-3 py-3 text-body',
                      checked && 'text-muted-foreground line-through',
                    )}
                  >
                    <Checkbox
                      className="mt-0.5 size-6"
                      checked={checked}
                      onCheckedChange={() => dispatch({ type: 'toggleChecked', id: item.id })}
                    />
                    <ItemLine item={item} factor={session.factor} />
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
