import { sourceUrl } from '@tanoor/core/import';
import { toSchemaOrgRecipe } from '@tanoor/core/recipes';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { ConverterSheet, FormError, LoadError, Page } from '@/components';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { type Recipe, useFamilyTree, useInstance, useRecipe, useRecordView } from '@/hooks';
import { converterLines, photoUrl } from '@/services';
import { Comments } from './Comments';
import { ImportReview } from './ImportReview';
import { OwnLabels } from './OrganiseActions';
import { RecipeActions } from './RecipeActions';
import { RecipeContent } from './RecipeContent';
import { RecipeSkeleton } from './RecipeSkeleton';

/** schema.org JSON-LD, only for shared recipes. `<` is escaped so a recipe's text can't end the script. */
function JsonLd({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  if (recipe.visibility !== 'public' && recipe.visibility !== 'unlisted') return null;
  // The server already put this recipe's JSON-LD in the page it served (for crawlers); don't add a second.
  if (document.head.querySelector(`script[data-recipe-id="${recipe.id}"]`)) return null;
  const original = recipe.isBasedOn?.recipe;
  const json = toSchemaOrgRecipe({
    document: recipe,
    imageUrls: [recipe.image, ...recipe.gallery].flatMap((id: string | null) =>
      id ? [`${window.location.origin}${photoUrl(id, 'display')}`] : [],
    ),
    author: recipe.author.name,
    isBasedOn: original ? `${window.location.origin}/recipes/${original.id}` : recipe.isBasedOnUrl,
    dateCreated: new Date(recipe.dateCreated),
    dateModified: new Date(recipe.dateModified),
    datePublished: recipe.datePublished ? new Date(recipe.datePublished) : null,
  });
  return <script type="application/ld+json">{JSON.stringify(json).replace(/</g, '\\u003c')}</script>;
}

/** "By Ada", linking to their public page when they have one. */
function Author({ author }: { readonly author: Recipe['author'] }): ReactElement {
  const { t } = useTranslation();
  const { handle } = author;
  if (!handle) return <>{t('recipes.view.author', { name: author.name })}</>;
  return (
    <>
      {t('recipes.view.byLabel')}{' '}
      <Link
        to="/u/$handle"
        params={{ handle }}
        className="rounded-sm text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {author.name}
      </Link>
    </>
  );
}

/** Credits the original, or says it is gone; never names an original the viewer may not see. */
function Attribution({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  if (!recipe.isBasedOn) return null;
  const original = recipe.isBasedOn.recipe;
  if (!original) return <p>{t('recipes.view.adaptedUnavailable')}</p>;
  return (
    <p>
      {t('recipes.view.adaptedFrom')}{' '}
      <Link
        to="/recipes/$recipeId"
        params={{ recipeId: original.id }}
        className="rounded-sm text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {original.name}
      </Link>{' '}
      {t('recipes.view.by', { name: original.author.name })}
    </p>
  );
}

/** Links to the family tree, only when the viewer can see an original or an adaptation to show there. */
function FamilyLink({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  const tree = useFamilyTree(recipe.id);
  if (!tree.data || tree.data.nodes.length < 2) return null;
  return (
    <p>
      <Link
        to="/recipes/$recipeId/family"
        params={{ recipeId: recipe.id }}
        className="rounded-sm text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {t('recipes.family.open')}
      </Link>
    </p>
  );
}

/** Credits the page or video it came from (schema.org isBasedOn). */
function SourceLink({ url }: { readonly url: string | null }): ReactElement | null {
  const { t } = useTranslation();
  // Only web addresses are ever stored; checked again before it becomes a link.
  const href = url && sourceUrl(url);
  if (!href) return null;
  return (
    <p>
      {t('imports.from')}{' '}
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="rounded-sm break-all text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {new URL(href).hostname}
      </a>
    </p>
  );
}

/** For the owner of a shared recipe: how often it was read (a person, once a day, never themselves). */
function ViewCount({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  if (recipe.viewCount === null || (recipe.visibility !== 'public' && recipe.visibility !== 'unlisted')) return null;
  return (
    <p>
      {t(recipe.viewCount === 1 ? 'recipes.view.viewCountOne' : 'recipes.view.viewCountOther', {
        count: recipe.viewCount,
      })}
    </p>
  );
}

function RecipeView({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const counting = Boolean(useInstance().data?.viewCounts);
  useRecordView(recipe, counting);
  return (
    <article>
      <title>{recipe.name}</title>
      {recipe.visibility === 'unlisted' || recipe.visibility === 'followers' ? (
        <meta name="robots" content="noindex" />
      ) : null}
      <JsonLd recipe={recipe} />
      {recipe.hidden ? (
        <Alert className="mb-4">
          <AlertTitle>{t('recipes.view.hiddenTitle')}</AlertTitle>
          <AlertDescription>{t('recipes.view.hiddenBody')}</AlertDescription>
        </Alert>
      ) : null}
      <ImportReview recipe={recipe} />
      <RecipeContent
        recipe={recipe}
        flagged={recipe.unparsedIngredientIds}
        byline={
          <>
            <p>
              <Author author={recipe.author} />
              {recipe.isOwner ? ` · ${t(`recipes.visibility.${recipe.visibility}`)}` : ''}
            </p>
            {counting ? <ViewCount recipe={recipe} /> : null}
            <Attribution recipe={recipe} />
            <FamilyLink recipe={recipe} />
            <SourceLink url={recipe.isBasedOnUrl} />
            <OwnLabels recipe={recipe} />
          </>
        }
        actions={<RecipeActions recipe={recipe} />}
        ingredientsAction={<ConverterSheet lines={converterLines(recipe.recipeIngredient)} className="h-11 px-3" />}
      />
      <Comments recipe={recipe} />
    </article>
  );
}

export function RecipePage({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const recipe = useRecipe(recipeId);
  return (
    // On phones the hero band is full bleed and meets the header.
    <Page width="recipe" className="pt-0 md:pt-8">
      {recipe.data ? (
        <RecipeView recipe={recipe.data} />
      ) : recipe.error instanceof ApiError && recipe.error.status === 404 ? (
        <FormError message={t('recipes.notFound')} />
      ) : recipe.isError ? (
        <LoadError message={t('recipes.loadError')} onRetry={() => void recipe.refetch()} />
      ) : (
        <RecipeSkeleton />
      )}
    </Page>
  );
}
