import { IconHeart, IconHeartFilled } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { type Recipe, useFavouriteToggle, useRecipeOrganisation } from '@/hooks';

/** Signed-in viewers only: the heart. Shown once the viewer's filing has loaded. */
export function FavouriteToggle({ recipeId }: { readonly recipeId: string }): ReactElement | null {
  const { t } = useTranslation();
  const org = useRecipeOrganisation(recipeId);
  const favourite = useFavouriteToggle();
  if (!org.data) return null;
  const on = org.data.isFavourite;
  const label = t(on ? 'organisation.favourite.remove' : 'organisation.favourite.add');
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="size-11"
        aria-label={label}
        title={label}
        aria-pressed={on}
        disabled={favourite.isPending(recipeId)}
        onClick={(): void => favourite.toggle({ id: recipeId, isFavourite: on })}
      >
        {on ? <IconHeartFilled aria-hidden /> : <IconHeart aria-hidden />}
      </Button>
      {favourite.isError ? (
        <p role="alert" className="order-last w-full text-end text-small text-destructive">
          {t('organisation.favourite.error')}
        </p>
      ) : null}
    </>
  );
}

/** The owner's own category and tags, as plain text under the byline; nothing for anyone else. */
export function OwnLabels({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  const org = useRecipeOrganisation(recipe.id);
  if (!recipe.isOwner || !org.data) return null;
  const { category, tags } = org.data;
  if (!category && !tags.length) return null;
  return (
    <p>
      {category ? t('organisation.view.category', { name: category.name }) : null}
      {category && tags.length ? ' · ' : null}
      {tags.length
        ? t('organisation.view.tags', { names: tags.map((x: { name: string }) => x.name).join(', ') })
        : null}
    </p>
  );
}
