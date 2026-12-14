import { IconArrowLeft } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import {
  EmptyState,
  FormError,
  GRID,
  HouseholdShareSheet,
  LoadError,
  LoadMoreButton,
  Page,
  RecipeCard,
  RecipeFilters,
  RecipeGridSkeleton,
} from '@/components';
import { Button } from '@/components/ui/button';
import {
  pagesItems,
  type RecipeSummary,
  useCollection,
  useCollectionFilters,
  useCollectionRecipes,
  useCollections,
  useFavouriteToggle,
  useLoadMore,
} from '@/hooks';
import { clearFilters, hasFilters } from '@/services/recipe-search';

/** The recipes saved in one collection (those you can still read), with the library's filters. */
export function CollectionPage({ collectionId }: { readonly collectionId: string }): ReactElement {
  const { t } = useTranslation();
  const { filters, setFilters } = useCollectionFilters();
  const recipes = useCollectionRecipes(collectionId, filters);
  const name = useCollection(collectionId).data?.name;
  // Only the owner's own list holds it: a collection shared with you can't be shared on.
  const own = useCollections().data?.some((c) => c.id === collectionId);
  const favourite = useFavouriteToggle();
  const list = useRef<HTMLUListElement>(null);
  const items = pagesItems<RecipeSummary>(recipes.data);
  const loadMore = useLoadMore(list, items.length, recipes.fetchNextPage);
  const notFound = recipes.error instanceof ApiError && recipes.error.status === 404;
  const back = (
    <Link
      to="/collections"
      className="inline-flex min-h-11 items-center gap-1 rounded-sm text-small underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
    >
      <IconArrowLeft aria-hidden className="rtl:-scale-x-100" />
      {t('organisation.collections.back')}
    </Link>
  );

  return (
    <Page
      title={notFound ? t('organisation.collections.notFoundTitle') : (name ?? t('organisation.collections.one'))}
      width="grid"
      before={back}
    >
      {notFound ? (
        <EmptyState message={t('organisation.collections.notFound')} />
      ) : (
        <>
          {own ? <HouseholdShareSheet resourceType="collection" resourceId={collectionId} name={name ?? ''} /> : null}
          <RecipeFilters
            mode="explore"
            filters={filters}
            onChange={setFilters}
            {...(recipes.data ? { resultCount: items.length, hasMore: recipes.hasNextPage } : {})}
          />
          {favourite.isError ? <FormError message={t('organisation.favourite.error')} /> : null}
          {recipes.data ? (
            items.length ? (
              <>
                <ul ref={list} className={GRID}>
                  {items.map((r: RecipeSummary) => (
                    <li key={r.id}>
                      <RecipeCard
                        recipe={r}
                        showAuthor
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
            ) : hasFilters(filters) ? (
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
                title={t('organisation.collections.emptyRecipesTitle')}
                message={t('organisation.collections.emptyRecipes')}
                action={
                  <Button asChild className="h-11 px-6">
                    <Link to="/recipes">{t('organisation.collections.toRecipes')}</Link>
                  </Button>
                }
              />
            )
          ) : recipes.isError ? (
            <LoadError message={t('organisation.collections.recipesError')} onRetry={() => void recipes.refetch()} />
          ) : (
            <RecipeGridSkeleton />
          )}
        </>
      )}
    </Page>
  );
}
