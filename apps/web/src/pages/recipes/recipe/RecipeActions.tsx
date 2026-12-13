import {
  IconChefHat,
  IconCopyPlus,
  IconDots,
  IconHistory,
  IconLogin2,
  IconPencil,
  IconShare,
  IconTrash,
} from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConverterSheet, FormError } from '@/components';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { type Recipe, useAdaptRecipe, useDeleteRecipe, useOnline, useSession } from '@/hooks';
import { toastSuccess } from '@/lib';
import { converterLines } from '@/services';
import { KeepOffline } from './KeepOffline';
import { OrganiseActions } from './OrganiseActions';
import { ReportAction } from './ReportAction';
import { ShareSheet } from './ShareSheet';

function OwnerActions({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const remove = useDeleteRecipe(recipe.id);
  // The menu opens the confirmation; the dialog is controlled so it outlives the menu closing.
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Button asChild variant="outline" className="h-11 px-4">
        <Link to="/recipes/$recipeId/edit" params={{ recipeId: recipe.id }}>
          <IconPencil aria-hidden />
          {t('recipes.view.edit')}
        </Link>
      </Button>
      <ShareSheet recipe={recipe} />
      <OrganiseActions recipe={recipe} />
      {/* Less frequent actions, so the row stays three buttons and fits a 375 px phone. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" className="size-11" aria-label={t('recipes.view.more')}>
            <IconDots aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-48">
          <DropdownMenuItem asChild>
            <Link to="/recipes/$recipeId/history" params={{ recipeId: recipe.id }}>
              <IconHistory aria-hidden />
              {t('recipes.view.history')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={(): void => setConfirming(true)}>
            <IconTrash aria-hidden />
            {t('recipes.view.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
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

/** The owner's controls with no connection: shown but disabled, with the reason beside them (never hidden). */
function OfflineActions({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const why = `offline-why-${recipe.id}`;
  return (
    <>
      {recipe.isOwner ? (
        <>
          <Button type="button" variant="outline" disabled aria-describedby={why} className="h-11 px-4">
            <IconPencil aria-hidden />
            {t('recipes.view.edit')}
          </Button>
          <Button type="button" variant="outline" disabled aria-describedby={why} className="h-11 px-4">
            <IconShare aria-hidden />
            {t('recipes.share.open')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled
            aria-describedby={why}
            className="size-11"
            aria-label={t('recipes.view.more')}
          >
            <IconDots aria-hidden />
          </Button>
        </>
      ) : (
        <Button type="button" variant="outline" disabled aria-describedby={why} className="h-11 px-4">
          <IconCopyPlus aria-hidden />
          {t('recipes.view.adapt')}
        </Button>
      )}
      <p id={why} className="w-full text-small text-muted-foreground">
        {recipe.isOwner ? t('offline.editsNeedConnection') : t('offline.adaptNeedsConnection')}
      </p>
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
        variant="outline"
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

/**
 * Cook is this page's one primary, for anyone who can read the recipe. The owner also edits, shares, and finds
 * history and delete under More; anyone else signed in adapts; a visitor is offered sign-in to adapt.
 * Signed-in viewers also get the favourite toggle and Organise.
 */
export function RecipeActions({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  const online = useOnline();
  return (
    <div className="flex flex-wrap gap-2 md:px-6">
      <Button asChild className="h-11 px-5">
        <Link to="/recipes/$recipeId/cook" params={{ recipeId: recipe.id }} search={{}}>
          <IconChefHat aria-hidden />
          {t('recipes.view.cook')}
        </Link>
      </Button>
      {session.data ? <KeepOffline recipeId={recipe.id} /> : null}
      <ConverterSheet lines={converterLines(recipe.recipeIngredient)} className="h-11 px-4" />
      {!online ? (
        <OfflineActions recipe={recipe} />
      ) : recipe.isOwner ? (
        <OwnerActions recipe={recipe} />
      ) : session.data ? (
        <>
          <AdaptAction recipe={recipe} />
          <OrganiseActions recipe={recipe} />
          <ReportAction recipe={recipe} />
        </>
      ) : session.isSuccess ? (
        <Button asChild variant="outline" className="h-11 px-4">
          <Link to="/sign-in">
            <IconLogin2 aria-hidden className="rtl:-scale-x-100" />
            {t('recipes.view.signInToAdapt')}
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
