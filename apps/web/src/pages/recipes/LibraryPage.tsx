import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { type RecipeSummary, useRecipes } from '@/hooks';

/** The signed-in cook's own recipes, newest change first (the server sends the first 50). */
export function LibraryPage(): ReactElement {
  const { t } = useTranslation();
  const recipes = useRecipes();
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-12 pt-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{t('recipes.library.title')}</h1>
        <Button asChild className="h-11 px-6">
          <Link to="/recipes/new">{t('recipes.library.new')}</Link>
        </Button>
      </div>
      {recipes.data ? (
        recipes.data.length ? (
          <ul className="flex flex-col">
            {recipes.data.map((r: RecipeSummary) => (
              <li
                key={r.id}
                className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-border py-3 first:border-t-0"
              >
                <Link
                  to="/recipes/$recipeId"
                  params={{ recipeId: r.id }}
                  className="inline-flex min-h-11 items-center rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
                >
                  {r.name}
                </Link>
                <span className="rounded-full border border-border px-2 py-0.5 text-sm text-muted-foreground">
                  {t(`recipes.visibility.${r.visibility}`)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{t('recipes.library.empty')}</p>
        )
      ) : recipes.isError ? (
        <div className="flex flex-col gap-4">
          <FormError message={t('recipes.library.loadError')} />
          <div>
            <Button className="h-11 px-6" onClick={() => void recipes.refetch()}>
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
