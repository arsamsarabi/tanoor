// Runs the SearchRecipesQuery port. The scope is built here from the session, never from the request.
import type { z } from '@hono/zod-openapi';
import { parseSearchText, type RecipeFilters, type SearchScope } from '@tanoor/core/recipes';
import { type Executor, repo } from '@tanoor/db';
import type { ExplorePage, ExploreQuery, LibraryQuery, RecipeSummaryPage } from './schemas';
import { exploreView, summaryView } from './view';

type Own = z.infer<typeof LibraryQuery>;
type Common = Pick<Own, 'q' | 'ingredient' | 'maxMinutes' | 'difficulty' | 'cuisine' | 'diet' | 'allergenFree'>;

const filtersOf = (q: Common): RecipeFilters => ({
  terms: parseSearchText(q.q ?? ''),
  ingredients: q.ingredient,
  maxMinutes: q.maxMinutes,
  difficulty: q.difficulty,
  cuisine: q.cuisine,
  diet: q.diet,
  allergenFree: q.allergenFree,
});

const ownFilters = (q: Own): RecipeFilters => ({
  ...filtersOf(q),
  categoryId: q.category,
  tagId: q.tag,
  favourite: q.favourite,
});

const page = (q: { limit: number; offset: number }): { limit: number; offset: number; sort: 'newest' } => ({
  limit: q.limit,
  offset: q.offset,
  sort: 'newest',
});

export async function searchOwn(
  db: Executor,
  scope: Extract<SearchScope, { userId: string }>,
  q: Own,
): Promise<z.infer<typeof RecipeSummaryPage>> {
  const result = await repo.searchRecipes(db)(scope, ownFilters(q), page(q));
  return { items: result.rows.map(summaryView), nextOffset: result.nextOffset };
}

/** Public recipes, plus Followers ones for Show: Following. `viewerId` marks favourites and picks the Show scope. */
export async function searchExplore(
  db: Executor,
  viewerId: string | null,
  q: z.infer<typeof ExploreQuery>,
): Promise<z.infer<typeof ExplorePage>> {
  const result = await repo.searchRecipes(db)({ kind: 'explore', viewerId, show: q.show }, filtersOf(q), {
    ...page(q),
    sort: q.sort,
  });
  return { items: result.rows.map(exploreView), nextOffset: result.nextOffset };
}

/** Whether Explore may be opened by this viewer: any signed-in user, a visitor only when the instance allows it. */
export async function exploreOpenTo(db: Executor, viewerId: string | null): Promise<boolean> {
  return viewerId !== null || (await repo.findInstanceSettings(db)).exploreSignedOut;
}
