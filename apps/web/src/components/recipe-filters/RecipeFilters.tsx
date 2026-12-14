import { IconAdjustmentsHorizontal, IconSearch } from '@tabler/icons-react';
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SheetTrigger } from '@/components/ui/sheet';
import type { RecipeFilters as Filters } from '@/schemas';
import { clearFilters, type FilterChip, filterCount, removeFilter } from '@/services/recipe-search';
import { ActiveFilters } from './ActiveFilters';
import { type FilterOption, FilterSheet } from './FilterSheet';

const DEBOUNCE_MS = 300;

/**
 * The filter bar shared by Library and Explore, on one row: a search box (applied after a short pause or on Enter),
 * the page's sort control if it has one, a Filters button that opens a Sheet, then the active filters as removable chips with Clear all, and a polite status line with
 * the number of recipes shown. Props in, changes out: the page owns the URL. Library mode adds category, tag and favourites.
 */
export function RecipeFilters({
  mode,
  filters,
  onChange,
  resultCount,
  hasMore = false,
  categories = [],
  tags = [],
  sort,
}: {
  readonly mode: 'library' | 'explore';
  readonly filters: Filters;
  readonly onChange: (next: Filters) => void;
  /** Recipes loaded so far; leave out while loading so nothing is announced. */
  readonly resultCount?: number;
  /** More pages exist, so the count is "so far". */
  readonly hasMore?: boolean;
  readonly categories?: readonly FilterOption[];
  readonly tags?: readonly FilterOption[];
  /** Sits between the search box and the Filters button. */
  readonly sort?: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(filters.q ?? '');
  // What this box last sent, so a URL change we caused isn't copied back over what the cook is still typing.
  const sent = useRef(filters.q ?? '');
  const count = filterCount(filters);
  // The pause outlives renders: when it ends, send what the filters are now, not when typing began.
  const latest = useRef({ filters, onChange });
  latest.current = { filters, onChange };

  useEffect(() => {
    if ((filters.q ?? '') !== sent.current) {
      sent.current = filters.q ?? '';
      setText(sent.current);
    }
  }, [filters.q]);

  const send = (value: string): void => {
    const q = value.trim();
    if (q === sent.current) return;
    sent.current = q;
    latest.current.onChange({ ...latest.current.filters, q: q || undefined });
  };

  useEffect(() => {
    const timer = setTimeout(() => send(text), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <div className="flex flex-col gap-2">
      {/* biome-ignore lint/a11y/useSemanticElements: the landmark wraps a form that submits on Enter; <search> has no submit semantics. */}
      <form
        role="search"
        className="flex items-center gap-2"
        onSubmit={(e: { preventDefault: () => void }): void => {
          e.preventDefault();
          send(text);
        }}
      >
        <div className="min-w-0 flex-1">
          <Label htmlFor="recipe-search" className="sr-only">
            {t('filters.searchLabel')}
          </Label>
          <div className="relative">
            <IconSearch
              aria-hidden
              className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="recipe-search"
              type="search"
              value={text}
              maxLength={200}
              placeholder={t('filters.searchPlaceholder')}
              className="ps-9"
              onChange={(e: { target: { value: string } }): void => setText(e.target.value)}
            />
          </div>
        </div>
        {sort}
        <FilterSheet
          open={open}
          onOpenChange={setOpen}
          mode={mode}
          filters={filters}
          categories={categories}
          tags={tags}
          onApply={(next: Filters): void => {
            // The search text lives in the box, not the sheet.
            onChange({ ...next, q: filters.q });
            setOpen(false);
          }}
          trigger={
            <SheetTrigger asChild>
              <Button type="button" variant="outline" className="h-11 min-w-11 px-3 sm:px-4">
                <IconAdjustmentsHorizontal aria-hidden />
                <span className="sr-only sm:not-sr-only">
                  {count ? t('filters.openWithCount', { count }) : t('filters.open')}
                </span>
                {count ? (
                  <span aria-hidden className="tabular-nums sm:hidden">
                    {count}
                  </span>
                ) : null}
              </Button>
            </SheetTrigger>
          }
        />
      </form>
      <ActiveFilters
        filters={filters}
        categories={categories}
        tags={tags}
        onRemove={(chip: FilterChip): void => onChange(removeFilter(filters, chip))}
        onClear={(): void => {
          sent.current = '';
          setText('');
          onChange(clearFilters());
        }}
      />
      <p role="status" aria-live="polite" className="text-small text-muted-foreground tabular-nums">
        {resultCount === undefined ? '' : t(hasMore ? 'filters.shownSoFar' : 'filters.shown', { count: resultCount })}
      </p>
    </div>
  );
}
