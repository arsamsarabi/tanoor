// Searching recipes: the port the database implements and the pure helpers around it.
import type { IngredientSection, RecipeDocument } from './document';
import { durationMinutes, totalTime } from './durations';
import type { Allergen, Difficulty, RestrictedDiet } from './vocabulary';

/**
 * Where a search looks. Library is the viewer's own recipes; Explore is Public recipes only, the same
 * rule as isListedOn; a collection is the recipes the user saved to it that they can still read. The
 * server picks the scope from the route, never from client input.
 */
export type SearchScope =
  | { kind: 'library'; userId: string }
  | { kind: 'collection'; userId: string; collectionId: string }
  | { kind: 'explore'; viewerId: string | null; show: ExploreShow }
  /** One cook's page: their Public recipes, and their Followers recipes too when the viewer follows them. */
  | { kind: 'cook'; viewerId: string | null };

/** `popular` is "Popular lately": hearts received in the last 14 days, newest first on a tie. */
export const EXPLORE_SORTS = ['newest', 'updated', 'favourited', 'adapted', 'popular'] as const;
export type ExploreSort = (typeof EXPLORE_SORTS)[number];

/** How many days of hearts "Popular lately" counts. */
export const POPULAR_DAYS = 14;

/** Explore's Show filter: whose recipes to list. One at a time, saved per person. */
export const EXPLORE_SHOWS = ['everyone', 'following', 'hearted', 'remixes'] as const;
export type ExploreShow = (typeof EXPLORE_SHOWS)[number];

/**
 * What each Show value needs before it lists anything, written per value so a new one has to say. The SQL
 * (db `exploreCondition`) switches over the same values and fails closed when a need is not met. A further
 * value is one more entry here and one more case there.
 */
export const EXPLORE_SHOW_NEEDS: Record<ExploreShow, { signedIn: boolean; social: boolean }> = {
  everyone: { signedIn: false, social: false },
  following: { signedIn: true, social: true },
  hearted: { signedIn: true, social: false },
  // Lists Public recipes only, so it needs no social switch.
  remixes: { signedIn: true, social: false },
};

/** The Show values this viewer can pick; the UI offers exactly these. */
export function availableShows(viewer: { signedIn: boolean; social: boolean }): ExploreShow[] {
  return EXPLORE_SHOWS.filter(
    (s) => (!EXPLORE_SHOW_NEEDS[s].signedIn || viewer.signedIn) && (!EXPLORE_SHOW_NEEDS[s].social || viewer.social),
  );
}

export interface RecipeFilters {
  /** Already run through parseSearchText. */
  terms: readonly string[];
  /** Every one must appear in an ingredient name. */
  ingredients: readonly string[];
  maxMinutes?: number;
  difficulty?: Difficulty;
  cuisine?: string;
  diet: readonly RestrictedDiet[];
  allergenFree: readonly Allergen[];
  /** The viewer's own labels and favourites: ignored in Explore. */
  categoryId?: string;
  tagId?: string;
  favourite?: boolean;
  /** Only this cook's recipes: a public profile's list. */
  authorId?: string;
}

export interface SearchPage {
  limit: number;
  offset: number;
  /** Explore only; the library orders by relevance when there is text, else by last change. */
  sort: ExploreSort;
}

export interface SearchResult<Row> {
  rows: Row[];
  nextOffset: number | null;
}

/** The port: the db package implements it, the server builds the scope and filters. */
export type SearchRecipesQuery<Row> = (
  scope: SearchScope,
  filters: RecipeFilters,
  page: SearchPage,
) => Promise<SearchResult<Row>>;

export const SEARCH_LIMITS = { terms: 8, termLength: 40, maxPage: 48, maxOffset: 10_000 } as const;

/**
 * The words of what the cook typed: lower-case runs of letters and digits, so no operator or quote
 * survives to become query syntax. At most 8 words of 40 characters.
 */
export function parseSearchText(text: string): string[] {
  const words =
    text
      .normalize('NFC')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words.slice(0, SEARCH_LIMITS.terms).map((w) => w.slice(0, SEARCH_LIMITS.termLength));
}

/** Ingredient names (and their alternatives') for the searchable ingredient column. */
export function ingredientNamesOf(sections: readonly IngredientSection[]): string {
  return sections.flatMap((s) => s.items.flatMap((i) => [i.name, ...i.alternatives.map((a) => a.name)])).join(' ');
}

/** The author's total time, else prep plus cook, in minutes; null when the recipe has no time. */
export function totalMinutes(doc: Pick<RecipeDocument, 'prepTime' | 'cookTime' | 'totalTime'>): number | null {
  const t = totalTime(doc);
  return t === null ? null : durationMinutes(t);
}

/** The columns derived from the document, kept in step with it by the service on every write. */
export function searchColumnsOf(doc: RecipeDocument): { ingredientText: string; totalMinutes: number | null } {
  return { ingredientText: ingredientNamesOf(doc.recipeIngredient), totalMinutes: totalMinutes(doc) };
}
