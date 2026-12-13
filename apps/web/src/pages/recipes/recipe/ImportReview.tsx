import { IconCheck, IconPencil } from '@tabler/icons-react';
import { canVerify } from '@tanoor/core/recipes';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { type Recipe, useOnline, useVerifyRecipe } from '@/hooks';

/** For the owner of an import: what nobody has checked yet, and how to say it is checked. */
export function ImportReview({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  const id = useId();
  const verify = useVerifyRecipe(recipe.id);
  const online = useOnline();
  const { unverifiedFields, unparsedIngredientIds } = recipe;
  // The notice leaves once checked, taking the focused button with it: say so where it was, and focus that.
  const done = useRef<HTMLParagraphElement>(null);
  const checked = verify.isSuccess && unverifiedFields.length === 0 && unparsedIngredientIds.length === 0;
  useEffect(() => {
    if (checked) done.current?.focus();
  }, [checked]);
  if (checked) {
    return (
      <p
        ref={done}
        role="status"
        tabIndex={-1}
        className="mb-4 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {t('imports.review.done')}
      </p>
    );
  }
  if (!recipe.isOwner || (unverifiedFields.length === 0 && unparsedIngredientIds.length === 0)) return null;
  const complete = canVerify(recipe);
  return (
    <section aria-labelledby={id} className="mb-4 flex flex-col gap-3 rounded-xl border bg-card p-4">
      <h2 id={id} className="text-group">
        {t('imports.review.title')}
      </h2>
      {unverifiedFields.length ? (
        <p>
          {t('imports.review.fields', {
            list: unverifiedFields.map((f) => t(`recipes.fields.${f}`)).join(', '),
          })}
        </p>
      ) : null}
      {unparsedIngredientIds.length ? (
        <p>{t('imports.review.lines', { count: unparsedIngredientIds.length })}</p>
      ) : null}
      {complete ? null : <p>{t('imports.review.incomplete')}</p>}
      {verify.isError ? <FormError message={t('imports.review.error')} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" className="h-11 px-4">
          <Link to="/recipes/$recipeId/edit" params={{ recipeId: recipe.id }}>
            <IconPencil aria-hidden />
            {t('imports.review.edit')}
          </Link>
        </Button>
        <Button
          type="button"
          className="h-11 px-4"
          disabled={!complete || !online || verify.isPending}
          onClick={(): void => verify.mutate()}
        >
          <IconCheck aria-hidden />
          {t('imports.review.verify')}
        </Button>
      </div>
    </section>
  );
}
