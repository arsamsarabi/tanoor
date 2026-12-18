// Counts a view of a shared recipe, once per visitor per day, for real readers only.
//
// What counts: a browser that fetched this from the recipe page (the web app sends it after the page has been
// on screen for a few seconds), reading a Public or Unlisted recipe that is not hidden, who is not its owner.
// What never counts: crawlers and link previews (they run no page script), prefetches, scripts, a second visit
// the same day, the owner's own visits, Private recipes shared with a household.
//
// A visitor is the signed-in account, else the address. The stored key is an HMAC of the day and that value,
// keyed by the server secret, so it does not hold the address and cannot be linked from one day to the next.
import { createHmac } from 'node:crypto';
import { isAutomated } from '@tanoor/core/views';
import { type Db, repo } from '@tanoor/db';
import { getRecipe } from '@/recipes/recipes-service';

export interface ViewRequest {
  recipeId: string;
  /** The signed-in reader, if any. */
  viewerId: string | null;
  /** The caller's address, as the rate limiter sees it. */
  ip: string;
  userAgent: string | undefined;
  /** The `Sec-Purpose` header: prefetch and prerender are not views. */
  purpose: string | undefined;
  /** The `Sec-Fetch-Site` header: a real browser says `same-origin` for the page's own request. */
  fetchSite: string | undefined;
}

const dayOf = (now: Date): string => now.toISOString().slice(0, 10);

export const visitorKey = (secret: string, day: string, who: string): string =>
  createHmac('sha256', secret).update(`${day}|${who}`).digest('hex').slice(0, 32);

/** True when it counted. Throws NotFoundError when the viewer may not read the recipe at all. */
export async function recordRecipeView(
  db: Db,
  secret: string,
  req: ViewRequest,
  now: Date = new Date(),
  purgeNow: boolean = Math.random() < 0.02,
): Promise<boolean> {
  const recipe = await getRecipe(db, req.recipeId, req.viewerId);
  if (!(recipe.visibility === 'public' || recipe.visibility === 'unlisted') || recipe.hiddenAt) return false;
  if (recipe.ownerUserId === req.viewerId) return false;
  if (req.fetchSite !== 'same-origin' || isAutomated(req.userAgent, req.purpose)) return false;
  const day = dayOf(now);
  const visitor = visitorKey(secret, day, req.viewerId ? `user:${req.viewerId}` : `ip:${req.ip}`);
  const counted = await db.transaction((tx) => repo.recordView(tx, recipe.id, visitor, day));
  // Yesterday's list can never matter again; clearing it now and then keeps the table small without a job.
  if (counted && purgeNow) await repo.purgeViewVisitors(db, day);
  return counted;
}
