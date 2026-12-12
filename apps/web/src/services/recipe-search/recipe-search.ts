import type { RecipeFilters } from '@/schemas';

/** Every filter the chips can show and remove (the search text has its own box). */
export type FilterKey =
  | 'maxMinutes'
  | 'difficulty'
  | 'cuisine'
  | 'ingredient'
  | 'diet'
  | 'allergenFree'
  | 'category'
  | 'tag'
  | 'favourite';

export interface FilterChip {
  readonly key: FilterKey;
  /** The one value of a list filter; absent for a single-value filter. */
  readonly value?: string;
}

const LISTS = ['ingredient', 'diet', 'allergenFree'] as const;

/** Drops empty values so the URL only carries what is set (and equal filters make equal URLs). */
export function cleanFilters<T extends RecipeFilters>(filters: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return out as T;
}

/** The chips for the active filters, one per value. */
export function filterChips(filters: RecipeFilters): FilterChip[] {
  const chips: FilterChip[] = [];
  for (const key of ['maxMinutes', 'difficulty', 'cuisine', 'category', 'tag', 'favourite'] as const)
    if (filters[key] !== undefined) chips.push({ key });
  for (const key of LISTS) for (const value of filters[key] ?? []) chips.push({ key, value });
  return chips;
}

export function removeFilter<T extends RecipeFilters>(filters: T, chip: FilterChip): T {
  const next: Record<string, unknown> = { ...filters };
  if (chip.value === undefined) delete next[chip.key];
  else next[chip.key] = (filters[chip.key as (typeof LISTS)[number]] ?? []).filter((v: string) => v !== chip.value);
  return cleanFilters(next as T);
}

/** Clear all: the search text and every filter. */
export const clearFilters = (): RecipeFilters => ({});

export const hasFilters = (filters: RecipeFilters): boolean => Object.keys(cleanFilters(filters)).length > 0;

/** How many filters the Filters button counts: everything but the search text. */
export const filterCount = (filters: RecipeFilters): number => filterChips(filters).length;

/** The API's query for these filters (repeat params for lists; `favourite` is the string the API expects). */
export function toApiQuery(filters: RecipeFilters): Record<string, unknown> {
  const { favourite, ...rest } = cleanFilters(filters);
  return favourite ? { ...rest, favourite: 'true' } : rest;
}
