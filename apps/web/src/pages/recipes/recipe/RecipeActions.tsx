import { IconCopyPlus, IconHistory, IconLogin2, IconPencil, IconTrash } from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import type { ReactElement } from 'react';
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
import { type Recipe, useAdaptRecipe, useDeleteRecipe, useSession } from '@/hooks';
import { toastSuccess } from '@/lib';
import { ShareSheet } from './ShareSheet';

function OwnerActions({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useDeleteRecipe(recipe.id);
  return (
    <>
      <Button asChild className="h-11 px-4">
        <Link to="/recipes/$recipeId/edit" params={{ recipeId: recipe.id }}>
          <IconPencil aria-hidden />
          {t('recipes.view.edit')}
        </Link>
      </Button>
      <ShareSheet recipe={recipe} />
      <Button asChild variant="outline" className="h-11 px-4">
        <Link to="/recipes/$recipeId/history" params={{ recipeId: recipe.id }}>
          <IconHistory aria-hidden />
          {t('recipes.view.history')}
        </Link>
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="ghost" className="h-11 px-4">
            <IconTrash aria-hidden />
            {t('recipes.view.delete')}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('recipes.view.deleteTitle', { name: recipe.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('recipes.view.deleteBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4">{t('recipes.view.keep')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 px-4"
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: (): void => {
                    toastSuccess(t('recipes.view.deleted', { name: recipe.name }));
                    void navigate({ to: '/recipes' });
                  },
                })
              }
            >
              <IconTrash aria-hidden />
              {t('recipes.view.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {remove.isError ? (
        <div className="w-full">
          <FormError message={t('recipes.view.deleteError')} />
        </div>
      ) : null}
    </>
  );
}

function AdaptAction({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const adapt = useAdaptRecipe(recipe.id);
  return (
    <>
      <Button
        type="button"
        className="h-11 px-4"
        disabled={adapt.isPending}
        onClick={() =>
          adapt.mutate(undefined, {
            onSuccess: (copy: Recipe) => void navigate({ to: '/recipes/$recipeId', params: { recipeId: copy.id } }),
          })
        }
      >
        <IconCopyPlus aria-hidden />
        {adapt.isPending ? t('recipes.view.adapting') : t('recipes.view.adapt')}
      </Button>
      {adapt.isError ? (
        <div className="w-full">
          <FormError message={t('recipes.view.adaptError')} />
        </div>
      ) : null}
    </>
  );
}

/** No Cook until E05. The owner edits (primary), shares, sees history or deletes; anyone else signed in adapts; a visitor is offered sign-in to adapt. */
export function RecipeActions({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  return (
    <div className="flex flex-wrap gap-2 md:px-6">
      {recipe.isOwner ? (
        <OwnerActions recipe={recipe} />
      ) : session.data ? (
        <AdaptAction recipe={recipe} />
      ) : session.isSuccess ? (
        <Button asChild className="h-11 px-4">
          <Link to="/sign-in">
            <IconLogin2 aria-hidden className="rtl:-scale-x-100" />
            {t('recipes.view.signInToAdapt')}
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
