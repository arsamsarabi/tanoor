// The recipe link each event may carry.
import { canLinkOriginal, NO_REACH } from '@tanoor/core/recipes';
import { type Db, repo } from '@tanoor/db';
import { linkedRecipes } from '@/meal-plan';

export type EventLink = (entry: repo.MealEntryRow) => string | null;

const recipeUrl = (appUrl: string, id: string): string => `${appUrl.replace(/\/$/, '')}/recipes/${id}`;

/** For a calendar with one reader (My meals, the feed): what the planner would link for them. */
export async function personalLinks(
  db: Db,
  userId: string,
  appUrl: string,
  entries: readonly repo.MealEntryRow[],
): Promise<EventLink> {
  const linked = await linkedRecipes(db, userId, entries);
  return (entry: repo.MealEntryRow): string | null => {
    const recipe = linked(entry);
    return recipe && recipeUrl(appUrl, recipe.id);
  };
}

/**
 * For what more than its signed-in reader may see. A household calendar is one object for every member: only a
 * Public recipe. The feed is whoever holds its address: pass `ownerId` to add that person's own recipes.
 */
export async function sharedLinks(
  db: Db,
  userId: string,
  appUrl: string,
  entries: readonly repo.MealEntryRow[],
  ownerId: string | null = null,
): Promise<EventLink> {
  const ids = [...new Set(entries.flatMap((e) => e.recipeId ?? []))];
  const open = new Set(
    (await repo.findRecipesForPlan(db, ids, userId))
      .filter((r) => canLinkOriginal(r, ownerId, NO_REACH))
      .map((r) => r.id),
  );
  return (entry: repo.MealEntryRow): string | null =>
    entry.recipeId && open.has(entry.recipeId) ? recipeUrl(appUrl, entry.recipeId) : null;
}
