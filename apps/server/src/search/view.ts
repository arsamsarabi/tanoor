// Maps search rows to response shapes.

import type { z } from '@hono/zod-openapi';
import { totalTime } from '@tanoor/core/recipes';
import type { repo } from '@tanoor/db';
import type { ExploreRecipe, RecipeSummary } from './schemas';

export const summaryView = (r: repo.SearchRow): z.infer<typeof RecipeSummary> => ({
  id: r.id,
  name: r.name,
  image: r.image,
  visibility: r.visibility,
  // The author's total, else prep plus cook.
  totalTime: totalTime(r),
  suitableForDiet: r.suitableForDiet,
  allergens: r.allergens,
  author: { name: r.authorName },
  isFavourite: r.isFavourite,
  dateModified: r.dateModified.toISOString(),
});

/** Explore lists Public recipes, which always have a made-Public time; the migration backfilled any gap. */
export const exploreView = (r: repo.SearchRow): z.infer<typeof ExploreRecipe> => ({
  ...summaryView(r),
  datePublished: (r.datePublished ?? r.dateModified).toISOString(),
  favouriteCount: r.favouriteCount,
  adaptationCount: r.adaptationCount,
});
