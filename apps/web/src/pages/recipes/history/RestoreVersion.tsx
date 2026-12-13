import { IconRestore } from '@tabler/icons-react';
import { useNavigate } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError } from '@/components';
import { Button } from '@/components/ui/button';
import { type Recipe, type RecipeVersion, useRecipe, useRestoreRecipeVersion } from '@/hooks';
import { toastSuccess } from '@/lib';
import { missingPhotos } from '@/services';

export interface RestoreVersionProps {
  readonly recipeId: string;
  readonly version: number;
  /** The snapshot on show, to tell the cook when a photo of it could not come back. */
  readonly document: RecipeVersion['document'];
}

/** What to say when a restore fails. Only a shared recipe can be refused for lack of a cover. */
const errorKey = (
  status: number,
  visibility: Recipe['visibility'],
): 'restoreStale' | 'restoreRefused' | 'restoreRefusedShared' | 'restoreError' => {
  if (status === 409) return 'restoreStale';
  if (status === 400) return visibility === 'private' ? 'restoreRefused' : 'restoreRefusedShared';
  return 'restoreError';
};

/** Restore on an older version's page. No confirmation: restoring the previous version undoes it. */
export function RestoreVersion({ recipeId, version, document }: RestoreVersionProps): ReactElement | null {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const live = useRecipe(recipeId);
  const restore = useRestoreRecipeVersion(recipeId);
  if (live.isError && !live.data)
    return <LoadError message={t('recipes.history.loadError')} onRetry={() => void live.refetch()} />;
  if (!live.data || live.data.version === version) return null;
  const { version: currentVersion, visibility } = live.data;

  const onRestored = (recipe: Recipe): void => {
    const lost = missingPhotos(document, recipe);
    // Lost photos first: a version that differs only by them restores as no change.
    if (lost) toastSuccess(t('recipes.history.restoredWithoutPhotos', { n: version, missing: lost }));
    else if (recipe.version === currentVersion) toastSuccess(t('recipes.history.unchanged', { n: version }));
    else toastSuccess(t('recipes.history.restored', { n: version }));
    void navigate({ to: '/recipes/$recipeId', params: { recipeId } });
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        className="h-11 px-4"
        disabled={restore.isPending}
        aria-describedby="restore-hint"
        onClick={() => restore.mutate({ version, currentVersion }, { onSuccess: onRestored })}
      >
        <IconRestore aria-hidden className="rtl:-scale-x-100" />
        {restore.isPending ? t('recipes.history.restoring') : t('recipes.history.restore')}
      </Button>
      <p id="restore-hint" className="text-small text-muted-foreground">
        {t('recipes.history.restoreHint')}
      </p>
      {restore.error ? (
        <FormError message={t(`recipes.history.${errorKey(restore.error.status, visibility)}`)} />
      ) : null}
    </div>
  );
}
