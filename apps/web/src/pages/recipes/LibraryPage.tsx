import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, LoadError } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type RecipeSummary, useRecipes } from '@/hooks';

/** Rows shaped like the library list: a name and a visibility chip. */
function LibrarySkeleton(): ReactElement {
  const { t } = useTranslation();
  return (
    <ContentSkeleton label={t('auth.loading')}>
      {['h-5 w-1/2', 'h-5 w-2/5', 'h-5 w-3/5', 'h-5 w-1/3'].map((name: string) => (
        <div key={name} className="flex items-center justify-between gap-2">
          <SkeletonBlock className={name} />
          <SkeletonBlock className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </ContentSkeleton>
  );
}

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
          <EmptyState
            message={t('recipes.library.empty')}
            action={
              <Button asChild className="h-11 px-6">
                <Link to="/recipes/new">{t('recipes.library.new')}</Link>
              </Button>
            }
          />
        )
      ) : recipes.isError ? (
        <LoadError message={t('recipes.library.loadError')} onRetry={() => void recipes.refetch()} />
      ) : (
        <LibrarySkeleton />
      )}
    </main>
  );
}
