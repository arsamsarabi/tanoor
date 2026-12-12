import { IconHeart, IconHeartFilled } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { type Recipe, useFavouriteToggle, useRecipeOrganisation } from '@/hooks';
import { OrganiseSheet } from './OrganiseSheet';

/** Signed-in viewers only: the favourite toggle and the Organise Sheet. Shown once the viewer's filing has loaded. */
export function OrganiseActions({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  const org = useRecipeOrganisation(recipe.id);
  const favourite = useFavouriteToggle();
  if (!org.data) return null;
  const on = org.data.isFavourite;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-11 px-4"
        aria-pressed={on}
        disabled={favourite.isPending(recipe.id)}
        onClick={(): void => favourite.toggle({ id: recipe.id, isFavourite: on })}
      >
        {on ? <IconHeartFilled aria-hidden /> : <IconHeart aria-hidden />}
        {t(on ? 'organisation.favourite.remove' : 'organisation.favourite.add')}
      </Button>
      <OrganiseSheet recipeId={recipe.id} isOwner={recipe.isOwner} org={org.data} />
      {favourite.isError ? (
        <p role="alert" className="w-full text-small text-destructive">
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
