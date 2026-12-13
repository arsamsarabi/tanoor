import { Link } from '@tanstack/react-router';
import { type ReactElement, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiError } from '@/api';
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
} from '@/components';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  type ExploreRecipe,
  pagesItems,
  useExplore,
  useExploreSearch,
  useFavouriteToggle,
  useLoadMore,
  useSession,
} from '@/hooks';
import { EXPLORE_SORTS, type ExploreSort, type RecipeFilters as Filters } from '@/schemas';
import { clearFilters, hasFilters } from '@/services/recipe-search';

/** What went wrong, in words: signed-out visitors can be turned away (401) or slowed down (429). */
function ExploreError({ error, onRetry }: { readonly error: ApiError; readonly onRetry: () => void }): ReactElement {
  const { t } = useTranslation();
  if (error.status === 401)
    return (
      <EmptyState
        message={t('explore.signedOut')}
        action={
          <Button asChild className="h-11 px-6">
            <Link to="/sign-in">{t('explore.signIn')}</Link>
          </Button>
        }
      />
    );
  return (
    <LoadError message={t(error.status === 429 ? 'explore.rateLimited' : 'explore.loadError')} onRetry={onRetry} />
  );
}

/** Public recipes from every cook, with the library's filters and four sorts. Signed-in cooks can heart what they find. */
export function ExplorePage(): ReactElement {
  const { t } = useTranslation();
  const sortId = useId();
  const { search, setSearch } = useExploreSearch();
  const { sort = 'newest', ...filters } = search;
  const recipes = useExplore(search);
  const session = useSession();
  const signedIn = Boolean(session.data);
  const favourite = useFavouriteToggle();
  const list = useRef<HTMLUListElement>(null);
  const items = pagesItems<ExploreRecipe>(recipes.data);
  const loadMore = useLoadMore(list, items.length, recipes.fetchNextPage);
  const change = (next: Filters, nextSort: ExploreSort = sort): void => setSearch({ ...next, sort: nextSort });

  return (
    <Page title={t('explore.title')} width="grid">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:w-64">
          <Label htmlFor={sortId}>{t('explore.sortLabel')}</Label>
          <Select value={sort} onValueChange={(v: string): void => change(filters, v as ExploreSort)}>
            <SelectTrigger id={sortId} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              {EXPLORE_SORTS.map((s: ExploreSort) => (
                <SelectItem key={s} value={s}>
                  {t(`explore.sort.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <RecipeFilters
          mode="explore"
          filters={filters}
          onChange={(next: Filters): void => change(next)}
          {...(recipes.data ? { resultCount: items.length, hasMore: recipes.hasNextPage } : {})}
        />
      </div>
      {favourite.isError ? <FormError message={t('organisation.favourite.error')} /> : null}
      {recipes.data ? (
        items.length ? (
          <>
            <ul ref={list} className={GRID}>
              {items.map((r: ExploreRecipe) => (
                <li key={r.id}>
                  <RecipeCard
                    recipe={r}
                    showAuthor
                    {...(signedIn
                      ? {
                          onToggleFavourite: (): void => favourite.toggle(r),
                          favouritePending: favourite.isPending(r.id),
                        }
                      : {})}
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
                onClick={(): void => change(clearFilters())}
              >
                {t('filters.clear')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            title={t('explore.emptyTitle')}
            message={t('explore.empty')}
            action={
              // Neither until the session is known, so a signed-in cook never sees Sign in flash by.
              session.isSuccess ? (
                <Button asChild className="h-11 px-6">
                  {signedIn ? (
                    <Link to="/recipes">{t('explore.toLibrary')}</Link>
                  ) : (
                    <Link to="/sign-in">{t('explore.signIn')}</Link>
                  )}
                </Button>
              ) : null
            }
          />
        )
      ) : recipes.isError ? (
        <ExploreError error={recipes.error} onRetry={(): void => void recipes.refetch()} />
      ) : (
        <RecipeGridSkeleton />
      )}
    </Page>
  );
}
