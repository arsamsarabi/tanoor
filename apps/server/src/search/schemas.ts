// Query and response shapes for searching recipes: the library, Explore and a collection's recipes.
import { z } from '@hono/zod-openapi';
import { VISIBILITIES } from '@tanoor/core/instance';
import {
  ALLERGENS,
  DIFFICULTIES,
  EXPLORE_SHOWS,
  EXPLORE_SORTS,
  RESTRICTED_DIETS,
  SEARCH_LIMITS,
} from '@tanoor/core/recipes';
import { Person } from '@/recipes/schemas';

const Diet = z.enum(RESTRICTED_DIETS).openapi('RestrictedDiet');
const Allergen = z.enum(ALLERGENS).openapi('Allergen');

/** Repeat a parameter for several values: `?diet=VeganDiet&diet=HalalDiet`. */
const many = <T extends z.ZodType>(item: T, max: number): z.ZodType<z.output<T>[], unknown> =>
  z.preprocess((v) => (v === undefined ? [] : [v].flat()), z.array(item).max(max)) as z.ZodType<z.output<T>[], unknown>;

const flag = z
  .enum(['true', 'false'])
  .optional()
  .transform((v): boolean => v === 'true');

/** Filters shared by the library and Explore. Unknown parameters are refused, so a filter can't be ignored silently. */
const Filters = {
  /** Words to look for in the name, description and ingredients. */
  q: z.string().max(200).optional(),
  /** Every one must appear in an ingredient name. */
  ingredient: many(z.string().trim().min(1).max(60), SEARCH_LIMITS.terms),
  /** At most this many minutes in total. */
  maxMinutes: z.coerce.number().int().min(1).max(100_000).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  cuisine: z.string().trim().min(1).max(200).optional(),
  diet: many(Diet, RESTRICTED_DIETS.length),
  allergenFree: many(Allergen, ALLERGENS.length),
  limit: z.coerce.number().int().min(1).max(SEARCH_LIMITS.maxPage).default(24),
  offset: z.coerce.number().int().min(0).max(SEARCH_LIMITS.maxOffset).default(0),
};

/** The viewer's own labels and favourites also narrow the library and a collection. */
export const LibraryQuery = z
  .object({ ...Filters, category: z.uuid().optional(), tag: z.uuid().optional(), favourite: flag })
  .strict();
/** `show` is who to list; the saved choice lives in /me/explore-show and the page sends it here. */
export const ExploreQuery = z
  .object({
    ...Filters,
    sort: z.enum(EXPLORE_SORTS).default('newest'),
    show: z.enum(EXPLORE_SHOWS).default('everyone'),
  })
  .strict();

export const RecipeSummary = z
  .object({
    id: z.uuid(),
    name: z.string(),
    image: z.string().nullable(),
    visibility: z.enum(VISIBILITIES),
    totalTime: z.string().nullable(),
    suitableForDiet: z.array(Diet),
    allergens: z.array(Allergen),
    author: Person,
    /** Whether the signed-in viewer has favourited it; always false signed out. */
    isFavourite: z.boolean(),
    dateModified: z.string().datetime(),
  })
  .openapi('RecipeSummary');

/** An Explore card: a summary of a Public recipe with when it was made Public and its two counts. */
export const ExploreRecipe = RecipeSummary.extend({
  datePublished: z.string().datetime(),
  favouriteCount: z.number().int(),
  adaptationCount: z.number().int(),
}).openapi('ExploreRecipe');

const page = <T extends z.ZodType>(
  item: T,
): z.ZodObject<{ items: z.ZodArray<T>; nextOffset: z.ZodNullable<z.ZodNumber> }> =>
  z.object({ items: z.array(item), nextOffset: z.number().int().nullable() });

export const RecipeSummaryPage = page(RecipeSummary).openapi('RecipeSummaryPage');
export const ExplorePage = page(ExploreRecipe).openapi('ExplorePage');
