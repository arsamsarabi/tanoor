import { IconArrowsSort } from '@tabler/icons-react';
import { availableShows, type ExploreShow } from '@tanoor/core/recipes';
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
  useExploreShow,
  useFavouriteToggle,
  useInstance,
  useLoadMore,
  useSaveExploreShow,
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

/** Public recipes from every cook (or the cooks you follow, or what you hearted), with the library's filters and five sorts. Signed-in cooks can heart what they find. */
export function ExplorePage(): ReactElement {
  const { t } = useTranslation();
  const sortId = useId();
  const showId = useId();
  const { search, setSearch } = useExploreSearch();
  const { sort = 'newest', ...filters } = search;
  const session = useSession();
  const signedIn = Boolean(session.data);
  const social = Boolean(useInstance().data?.social);
  const saved = useExploreShow(signedIn);
  const saveShow = useSaveExploreShow();
  const shows = availableShows({ signedIn, social });
  // A saved choice the instance no longer offers (social switched off) falls back to Everyone.
  const show: ExploreShow = saved.data && shows.includes(saved.data) ? saved.data : 'everyone';
  // Signed in, wait for the saved choice so the list does not flash Everyone first.
  const recipes = useExplore(search, show, !signedIn || !saved.isPending);
  const favourite = useFavouriteToggle();
  const list = useRef<HTMLUListElement>(null);
  const items = pagesItems<ExploreRecipe>(recipes.data);
  const loadMore = useLoadMore(list, items.length, recipes.fetchNextPage);
  const change = (next: Filters, nextSort: ExploreSort = sort): void => setSearch({ ...next, sort: nextSort });

  return (
    <Page title={t('explore.title')} width="grid">
      <RecipeFilters
        mode="explore"
        filters={filters}
        onChange={(next: Filters): void => change(next)}
        {...(recipes.data ? { resultCount: items.length, hasMore: recipes.hasNextPage } : {})}
        sort={
          <>
            {shows.length > 1 ? (
              <>
                <Label htmlFor={showId} className="sr-only">
                  {t('explore.showLabel')}
                </Label>
                <Select value={show} onValueChange={(v: string): void => saveShow.mutate(v as ExploreShow)}>
                  <SelectTrigger id={showId} className="min-w-11 shrink-0 sm:w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" align="end">
                    {shows.map((s: ExploreShow) => (
                      <SelectItem key={s} value={s}>
                        {t(`explore.show.${s}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            ) : null}
            <Label htmlFor={sortId} className="sr-only">
              {t('explore.sortLabel')}
            </Label>
            <Select value={sort} onValueChange={(v: string): void => change(filters, v as ExploreSort)}>
              {/* A phone has room for the icon only; the chosen sort stays in the button for screen readers. */}
              <SelectTrigger
                id={sortId}
                className="min-w-11 shrink-0 max-sm:justify-center max-sm:px-0 sm:w-52 max-sm:[&>svg:last-child]:hidden"
              >
                <IconArrowsSort aria-hidden className="text-muted-foreground" />
                <span className="sr-only sm:not-sr-only sm:me-auto">
                  <SelectValue />
                </span>
              </SelectTrigger>
              <SelectContent position="popper" align="end">
                {EXPLORE_SORTS.map((s: ExploreSort) => (
                  <SelectItem key={s} value={s}>
                    {t(`explore.sort.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />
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
            title={show === 'everyone' ? t('explore.emptyTitle') : t(`explore.emptyShow.${show}Title`)}
            message={show === 'everyone' ? t('explore.empty') : t(`explore.emptyShow.${show}`)}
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
