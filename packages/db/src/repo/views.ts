// Counting views of shared recipes. The service decides who counts; this only keeps the numbers honest.
import { eq, lt, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { recipes, recipeViewVisitors } from '../schema';

/**
 * Counts one view unless this visitor was already counted for this recipe on this day (`YYYY-MM-DD`).
 * True when it counted. The unique row decides, so two requests at once from the same visitor count once.
 * Run it in a transaction, so a failed increment leaves no row behind.
 */
export async function recordView(db: Executor, recipeId: string, visitor: string, day: string): Promise<boolean> {
  const inserted = await db
    .insert(recipeViewVisitors)
    .values({ recipeId, visitor, day })
    .onConflictDoNothing()
    .returning({ recipeId: recipeViewVisitors.recipeId });
  if (inserted.length === 0) return false;
  await db
    .update(recipes)
    .set({ viewCount: sql`${recipes.viewCount} + 1` })
    .where(eq(recipes.id, recipeId));
  return true;
}

/** Forgets who was counted before `day`; yesterday's list can never matter again. */
export async function purgeViewVisitors(db: Executor, before: string): Promise<void> {
  await db.delete(recipeViewVisitors).where(lt(recipeViewVisitors.day, before));
}
