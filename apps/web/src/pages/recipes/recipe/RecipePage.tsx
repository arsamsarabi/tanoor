import { toSchemaOrgRecipe } from '@tanoor/core/recipes';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { type Recipe, useRecipe } from '@/hooks';
import { RecipeActions } from './RecipeActions';
import { RecipeContent } from './RecipeContent';

/** schema.org JSON-LD, only for shared recipes. `<` is escaped so a recipe's text can't end the script. */
function JsonLd({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  if (recipe.visibility === 'private') return null;
  const original = recipe.isBasedOn?.recipe;
  const json = toSchemaOrgRecipe({
    document: recipe,
    imageUrl: null,
    author: recipe.author.name,
    isBasedOn: original ? `${window.location.origin}/recipes/${original.id}` : null,
    dateCreated: new Date(recipe.dateCreated),
    dateModified: new Date(recipe.dateModified),
    datePublished: recipe.datePublished ? new Date(recipe.datePublished) : null,
  });
  return <script type="application/ld+json">{JSON.stringify(json).replace(/</g, '\\u003c')}</script>;
}

/** Credits the original, or says it is gone; never names an original the viewer may not see. */
function Attribution({ recipe }: { readonly recipe: Recipe }): ReactElement | null {
  const { t } = useTranslation();
  if (!recipe.isBasedOn) return null;
  const original = recipe.isBasedOn.recipe;
  if (!original) return <p className="text-sm text-muted-foreground">{t('recipes.view.adaptedUnavailable')}</p>;
  return (
    <p className="text-sm text-muted-foreground">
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

function RecipeView({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  return (
    <article className="flex flex-col gap-6">
      <title>{recipe.name}</title>
      {recipe.visibility === 'unlisted' ? <meta name="robots" content="noindex" /> : null}
      <JsonLd recipe={recipe} />
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">{recipe.name}</h1>
        <p className="text-muted-foreground">
          {t('recipes.view.author', { name: recipe.author.name })}
          {recipe.isOwner ? ` · ${t(`recipes.visibility.${recipe.visibility}`)}` : ''}
        </p>
        <Attribution recipe={recipe} />
        {recipe.description ? <p className="whitespace-pre-line">{recipe.description}</p> : null}
      </header>
      <RecipeActions recipe={recipe} />
      <RecipeContent recipe={recipe} />
    </article>
  );
}

export function RecipePage({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const recipe = useRecipe(recipeId);
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-12 pt-8">
      {recipe.data ? (
        <RecipeView recipe={recipe.data} />
      ) : recipe.error instanceof ApiError && recipe.error.status === 404 ? (
        <FormError message={t('recipes.notFound')} />
      ) : recipe.isError ? (
        <div className="flex flex-col gap-4">
          <FormError message={t('recipes.loadError')} />
          <div>
            <Button className="h-11 px-6" onClick={() => void recipe.refetch()}>
              {t('auth.errors.retry')}
            </Button>
          </div>
        </div>
      ) : (
        <p role="status">{t('auth.loading')}</p>
      )}
    </main>
  );
}
