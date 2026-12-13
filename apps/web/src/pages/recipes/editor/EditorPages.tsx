import { IconDownload, IconRefresh } from '@tabler/icons-react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError, LoadError, Page } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type Recipe, type RecipeInput, useCreateRecipe, useEditRecipe, useRecipe } from '@/hooks';
import { toastSuccess } from '@/lib';
import { newRecipeDraft, recipeDraftOf } from '@/services';
import { RecipeEditor } from './RecipeEditor';

/** `source` is the address of a recipe being typed in by hand; it is saved with it. */
export function NewRecipePage(): ReactElement {
  const { source } = useSearch({ strict: false });
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateRecipe();
  const [initial] = useState(newRecipeDraft);
  return (
    // As wide as the recipe page, so Preview matches it; the form tabs keep to a reading width.
    <Page title={t('recipes.editor.newTitle')} width="recipe">
      {source ? (
        <p className="text-small break-all text-muted-foreground">{t('imports.keeping', { url: source })}</p>
      ) : (
        <Button asChild variant="outline" className="h-11 self-start px-4">
          <Link to="/recipes/import">
            <IconDownload aria-hidden />
            {t('imports.fromLink')}
          </Link>
        </Button>
      )}
      <RecipeEditor
        initial={initial}
        saving={create.isPending}
        onCancel={(): void => void navigate({ to: '/recipes' })}
        saveError={create.isError ? <FormError message={t('recipes.editor.saveError')} /> : null}
        onSave={(doc: RecipeInput): void =>
          create.mutate(source ? { ...doc, isBasedOnUrl: source } : doc, {
            onSuccess: (r: Recipe): void => {
              toastSuccess(t('recipes.editor.saved', { name: r.name }));
              void navigate({ to: '/recipes/$recipeId', params: { recipeId: r.id }, ignoreBlocker: true });
            },
          })
        }
      />
    </Page>
  );
}

/** Editing sends the version the draft started from; a 409 offers Reload, which starts again from the latest. */
function EditForm({
  recipe,
  tab,
  onReload,
}: {
  readonly recipe: Recipe;
  readonly tab?: 'photos' | undefined;
  readonly onReload: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const edit = useEditRecipe(recipe.id);
  const [initial] = useState(() => recipeDraftOf(recipe));
  const stale = edit.error instanceof ApiError && edit.error.status === 409;
  return (
    <RecipeEditor
      initial={initial}
      initialTab={tab}
      coverRequired={recipe.visibility !== 'private'}
      saving={edit.isPending}
      onCancel={(): void => void navigate({ to: '/recipes/$recipeId', params: { recipeId: recipe.id } })}
      saveError={
        stale ? (
          <div className="flex flex-col gap-3">
            <FormError message={t('recipes.editor.staleError')} />
            <div>
              <Button type="button" className="h-11 px-6" onClick={onReload}>
                <IconRefresh aria-hidden />
                {t('recipes.editor.reload')}
              </Button>
            </div>
          </div>
        ) : edit.isError ? (
          <FormError message={t('recipes.editor.saveError')} />
        ) : null
      }
      onSave={(doc: RecipeInput): void =>
        edit.mutate(
          { ...doc, version: recipe.version },
          {
            onSuccess: (r: Recipe): void => {
              toastSuccess(t('recipes.editor.saved', { name: r.name }));
              void navigate({ to: '/recipes/$recipeId', params: { recipeId: recipe.id }, ignoreBlocker: true });
            },
          },
        )
      }
    />
  );
}

/** Shaped like the editor: labelled fields, then Save. */
function EditorSkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      {['name', 'description', 'cuisine'].map((field: string) => (
        <div key={field} className="flex flex-col gap-2">
          <SkeletonBlock className="h-4 w-28" />
          <SkeletonBlock className={field === 'description' ? 'h-24' : 'h-11'} />
        </div>
      ))}
      <SkeletonBlock className="h-11 w-28" />
    </ContentSkeleton>
  );
}

export function EditRecipePage({
  recipeId,
  tab,
}: {
  readonly recipeId: string;
  readonly tab?: 'photos' | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const recipe = useRecipe(recipeId);
  // Bumped by Reload, so the form starts over from the refetched recipe even at the same version.
  const [generation, setGeneration] = useState(0);
  const reload = (): void => {
    void recipe.refetch().then((r: { isSuccess: boolean }): void => {
      // A failed refetch keeps the draft, so the author's edits aren't thrown away.
      if (r.isSuccess) setGeneration((g: number) => g + 1);
    });
  };
  const notFound = (recipe.error instanceof ApiError && recipe.error.status === 404) || recipe.data?.isOwner === false;
  return (
    <Page title={t('recipes.editor.editTitle')} width="recipe">
      {notFound ? (
        <FormError message={t('recipes.notFound')} />
      ) : recipe.data ? (
        <>
          {/* A failed Reload: the draft stays as it was. */}
          {recipe.isRefetchError ? <FormError message={t('recipes.loadError')} /> : null}
          <EditForm key={`${recipe.data.version}-${generation}`} recipe={recipe.data} tab={tab} onReload={reload} />
        </>
      ) : recipe.isError ? (
        <LoadError message={t('recipes.loadError')} onRetry={() => void recipe.refetch()} />
      ) : (
        <EditorSkeleton />
      )}
    </Page>
  );
}
