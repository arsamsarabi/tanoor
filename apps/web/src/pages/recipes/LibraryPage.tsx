import { IconPlus } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, GRID, LoadError, RecipeCard } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type RecipeSummary, useRecipes } from '@/hooks';

/** Cards shaped like the library grid: the tile, a title and a metadata line. */
function LibrarySkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      <div className={GRID}>
        {['w-3/4', 'w-1/2', 'w-2/3', 'w-3/5'].map((title: string) => (
          <div key={title} className="flex flex-col overflow-hidden rounded-xl border">
            <SkeletonBlock className="aspect-[4/3] rounded-none" />
            <div className="flex flex-col gap-2 p-4">
              <SkeletonBlock className={`h-5 ${title}`} />
              <SkeletonBlock className="h-4 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </ContentSkeleton>
  );
}

/** The signed-in cook's own recipes, newest change first (the server sends the first 50). */
export function LibraryPage(): ReactElement {
  const { t } = useTranslation();
  const recipes = useRecipes();
  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 pb-12 pt-8 md:px-8">
      <h1 className="mb-6 font-heading text-title">{t('recipes.library.title')}</h1>
      {recipes.data ? (
        recipes.data.length ? (
          <ul className={GRID}>
            {recipes.data.map((r: RecipeSummary) => (
              <li key={r.id}>
                <RecipeCard recipe={r} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            message={t('recipes.library.empty')}
            action={
              <Button asChild className="h-11 px-6">
                <Link to="/recipes/new">
                  <IconPlus aria-hidden />
                  {t('recipes.library.new')}
                </Link>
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
