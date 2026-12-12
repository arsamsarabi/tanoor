import { ALLERGENS, DIFFICULTIES, RESTRICTED_DIETS } from '@tanoor/core/recipes';
import { z } from 'zod';

// Route search params arrive JSON-parsed (`q=123` is a number), and anything bad in a pasted link is
// dropped (`.catch`) rather than failing the page, so a stale or hand-edited URL still opens.
// biome-ignore lint/nursery/useExplicitType: the inferred Zod type is what keeps the keys optional.
const text = (max: number) =>
  z
    .union([z.string(), z.number()])
    .transform((v: string | number): string => String(v).trim())
    .pipe(z.string().min(1).max(max))
    .optional()
    .catch(undefined);

// biome-ignore lint/nursery/useExplicitType: the inferred Zod type is what keeps the keys optional.
const list = <T extends z.ZodType>(item: T, max: number) =>
  // A lone value (`?diet=VeganDiet`) is one entry, not a bad list.
  z
    .preprocess((v: unknown): unknown => (v === undefined || Array.isArray(v) ? v : [v]), z.array(item).min(1).max(max))
    .optional()
    .catch(undefined);

const base = {
  q: text(200),
  ingredient: list(z.string().trim().min(1).max(60), 8),
  maxMinutes: z.number().int().min(1).max(100_000).optional().catch(undefined),
  difficulty: z.enum(DIFFICULTIES).optional().catch(undefined),
  cuisine: text(200),
  diet: list(z.enum(RESTRICTED_DIETS), RESTRICTED_DIETS.length),
  allergenFree: list(z.enum(ALLERGENS), ALLERGENS.length),
};

export const EXPLORE_SORTS = ['newest', 'updated', 'favourited', 'adapted'] as const;
export type ExploreSort = (typeof EXPLORE_SORTS)[number];

/** A collection's filters: the shared ones only (a collection has no labels of its own to filter by). */
export const collectionSearchSchema = z.object(base);
export type CollectionFilters = z.infer<typeof collectionSearchSchema>;

/** The library's filters: the shared ones plus the cook's own labels and favourites. */
export const librarySearchSchema = z.object({
  ...base,
  category: z.string().uuid().optional().catch(undefined),
  tag: z.string().uuid().optional().catch(undefined),
  favourite: z
    .preprocess((v: unknown): unknown => (v === 'true' ? true : v), z.literal(true))
    .optional()
    .catch(undefined),
});
export type RecipeFilters = z.infer<typeof librarySearchSchema>;

/** Explore's filters: no labels or favourites (they are the viewer's private data), plus the sort. */
export const exploreSearchSchema = z.object({
  ...base,
  sort: z.enum(EXPLORE_SORTS).optional().catch(undefined),
});
export type ExploreSearch = z.infer<typeof exploreSearchSchema>;
