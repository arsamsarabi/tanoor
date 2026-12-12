import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback, useMemo } from 'react';
import {
  type CollectionFilters,
  collectionSearchSchema,
  type ExploreSearch,
  exploreSearchSchema,
  librarySearchSchema,
  type RecipeFilters,
} from '@/schemas';
import { cleanFilters } from '@/services/recipe-search';

/**
 * The current page's filters, read from the URL (so a view is linkable and Back works) and validated;
 * `setFilters` writes them back without adding a history entry per keystroke. Works on any route.
 */
export function useRecipeFilters(): {
  readonly filters: RecipeFilters;
  readonly setFilters: (next: RecipeFilters) => void;
} {
  const raw: unknown = useSearch({ strict: false });
  const navigate = useNavigate();
  const filters = useMemo(() => cleanFilters(librarySearchSchema.parse(raw)), [raw]);
  const setFilters = useCallback(
    (next: RecipeFilters): void => {
      // `as never`: the route is unknown here, so its search type can't be named.
      void navigate({ to: '.', search: (() => cleanFilters(next)) as never, replace: true });
    },
    [navigate],
  );
  return { filters, setFilters };
}

/** Explore's filters and sort from the URL; changing a filter keeps the sort, and `newest` is the default so it stays out of the URL. */
export function useExploreSearch(): {
  readonly search: ExploreSearch;
  readonly setSearch: (next: ExploreSearch) => void;
} {
  const raw: unknown = useSearch({ strict: false });
  const navigate = useNavigate();
  const search = useMemo(() => cleanFilters(exploreSearchSchema.parse(raw)), [raw]);
  const setSearch = useCallback(
    (next: ExploreSearch): void => {
      const { sort, ...rest } = next;
      void navigate({
        to: '.',
        search: (() => cleanFilters(sort && sort !== 'newest' ? { ...rest, sort } : rest)) as never,
        replace: true,
      });
    },
    [navigate],
  );
  return { search, setSearch };
}

/** A collection page's filters from the URL: only the shared ones, so a pasted `?favourite=true` is dropped. */
export function useCollectionFilters(): {
  readonly filters: CollectionFilters;
  readonly setFilters: (next: CollectionFilters) => void;
} {
  const raw: unknown = useSearch({ strict: false });
  const navigate = useNavigate();
  const filters = useMemo(() => cleanFilters(collectionSearchSchema.parse(raw)), [raw]);
  const setFilters = useCallback(
    (next: CollectionFilters): void => {
      void navigate({ to: '.', search: (() => cleanFilters(next)) as never, replace: true });
    },
    [navigate],
  );
  return { filters, setFilters };
}
