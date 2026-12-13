import { IconCheck, IconPencil, IconTrash } from '@tabler/icons-react';
import { canVerify } from '@tanoor/core/recipes';
import { Link, useNavigate } from '@tanstack/react-router';
import { type ReactElement, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { type Recipe, useDeleteRecipe, useOnline, useVerifyRecipe } from '@/hooks';
import { toastSuccess } from '@/lib';

/** For the owner of an import: what nobody has checked yet, and how to say it is checked. */
export function ImportReview({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  const id = useId();
  const verify = useVerifyRecipe(recipe.id);
  const remove = useDeleteRecipe(recipe.id);
  const navigate = useNavigate();
  const [discarding, setDiscarding] = useState(false);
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
      {remove.isError ? <FormError message={t('imports.review.discardError')} /> : null}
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
        <AlertDialog open={discarding} onOpenChange={setDiscarding}>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="ghost" className="h-11 px-4" disabled={!online || remove.isPending}>
              <IconTrash aria-hidden />
              {t('imports.review.discard')}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('imports.review.discardTitle', { name: recipe.name })}</AlertDialogTitle>
              <AlertDialogDescription>{t('imports.review.discardBody')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 px-4">{t('imports.review.keep')}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                className="h-11 px-4"
                onClick={(): void =>
                  remove.mutate(undefined, {
                    onSuccess: (): void => {
                      toastSuccess(t('imports.review.discarded', { name: recipe.name }));
                      void navigate({ to: '/recipes/import' });
                    },
                  })
                }
              >
                {t('imports.review.discard')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </section>
  );
}
