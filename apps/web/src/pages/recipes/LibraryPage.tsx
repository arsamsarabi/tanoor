import { IconDownload, IconPlus } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  EmptyState,
  FormError,
  GRID,
  LoadError,
  LoadMoreButton,
  Page,
  RecipeCard,
  RecipeFilters,
  RecipeGridSkeleton,
  RecipePlaceholder,
  SectionTabs,
} from '@/components';
import { Button } from '@/components/ui/button';
import {
  pagesItems,
  type RecipeSummary,
  useCategories,
  useFavouriteToggle,
  useLoadMore,
  useOnline,
  useRecipeFilters,
  useRecipes,
  useTags,
} from '@/hooks';
import { UsageNotice } from '@/pages/admin';
import { clearFilters, hasFilters } from '@/services/recipe-search';

/** The signed-in cook's own recipes, newest change first (best match first while searching), 24 at a time. */
export function LibraryPage(): ReactElement {
  const { t } = useTranslation();
  const { filters, setFilters } = useRecipeFilters();
  const recipes = useRecipes(filters);
  const online = useOnline();
  const categories = useCategories().data ?? [];
  const tags = useTags().data ?? [];
  const favourite = useFavouriteToggle();
  const list = useRef<HTMLUListElement>(null);
  const items = pagesItems<RecipeSummary>(recipes.data);
  const loadMore = useLoadMore(list, items.length, recipes.fetchNextPage);
  const filtered = hasFilters(filters);
  // Nothing to search yet, and on a phone the search bar would push Import behind the dock.
  const firstUse = recipes.data !== undefined && !items.length && !filtered;

  return (
    <Page title={t('nav.library')} tabs={<SectionTabs section="library" />} width="grid">
      <UsageNotice />
      {firstUse ? null : (
        <RecipeFilters
          mode="library"
          filters={filters}
          onChange={setFilters}
          categories={categories}
          tags={tags}
          {...(recipes.data ? { resultCount: items.length, hasMore: recipes.hasNextPage } : {})}
        />
      )}
      {favourite.isError ? <FormError message={t('organisation.favourite.error')} /> : null}
      {recipes.data ? (
        items.length ? (
          <>
            <ul ref={list} className={GRID}>
              {items.map((r: RecipeSummary) => (
                <li key={r.id}>
                  <RecipeCard
                    recipe={r}
                    onToggleFavourite={(): void => favourite.toggle(r)}
                    favouritePending={favourite.isPending(r.id)}
                  />
                </li>
              ))}
            </ul>
            {recipes.hasNextPage ? (
              <LoadMoreButton
                loading={recipes.isFetchingNextPage}
                failed={recipes.isFetchNextPageError}
                onClick={(): void => void loadMore()}
              />
            ) : null}
          </>
        ) : filtered ? (
          <EmptyState
            message={t('filters.noMatch')}
            action={
              <Button
                type="button"
                variant="outline"
                className="h-11 px-6"
                onClick={(): void => setFilters(clearFilters())}
              >
                {t('filters.clear')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            art={<RecipePlaceholder seed="Tanoor" shape="tile" sizes="9rem" className="aspect-4/3 w-36 rounded-lg" />}
            title={t('recipes.library.emptyTitle')}
            message={t('recipes.library.empty')}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild className="h-11 px-6">
                  <Link to="/recipes/import">
                    <IconDownload aria-hidden />
                    {t('imports.fromLink')}
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-11 px-6">
                  <Link to="/recipes/new">
                    <IconPlus aria-hidden />
                    {t('recipes.library.new')}
                  </Link>
                </Button>
              </div>
            }
          />
        )
      ) : recipes.isError ? (
        <>
          <LoadError message={t('recipes.library.loadError')} onRetry={() => void recipes.refetch()} />
          {online ? null : (
            <Button asChild variant="outline" className="h-11 self-start px-4">
              <Link to="/offline">{t('offline.bannerLink')}</Link>
            </Button>
          )}
        </>
      ) : (
        <RecipeGridSkeleton />
      )}
    </Page>
  );
}
