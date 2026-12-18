// Reporting a recipe, and the admin's moderation actions. Routes stay thin: the rules live here.

import type { z } from '@hono/zod-openapi';
import { ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { type ReportReason, softLimitLevel } from '@tanoor/core/instance';
import { canRead } from '@tanoor/core/recipes';
import { type Db, repo } from '@tanoor/db';
import type { ModerationItem, Usage } from './schemas';

export const NOT_FOUND = 'Recipe not found';
export const REPORTS_OFF = 'Reports are turned off on this Tanoor.';
export const OWN_RECIPE = "You can't report your own recipe.";

export async function reportRecipe(
  db: Db,
  userId: string,
  recipeId: string,
  report: { reason: ReportReason; note: string | null },
): Promise<void> {
  if (!(await repo.findInstanceSettings(db)).reportButton) throw new ForbiddenError(REPORTS_OFF);
  const row = await repo.findRecipe(db, recipeId);
  // Not readable is "not found", so a report can't probe for a Private or hidden recipe.
  // Visibility and follows, not household grants: a report puts the recipe in the admin's queue.
  const follows = row?.visibility === 'followers' && (await repo.isFollowing(db, userId, row.ownerUserId));
  if (!row || !canRead(row, userId, { granted: false, follows })) throw new NotFoundError(NOT_FOUND);
  if (row.ownerUserId === userId) throw new ValidationError(OWN_RECIPE);
  await repo.createReport(db, { id: crypto.randomUUID(), recipeId, reporterUserId: userId, ...report });
}

export async function moderationQueue(db: Db): Promise<z.infer<typeof ModerationItem>[]> {
  return (await repo.listModeration(db)).map((i) => ({
    recipe: {
      id: i.recipeId,
      name: i.name,
      description: i.description,
      visibility: i.visibility,
      ownerName: i.ownerName,
    },
    hidden: i.hiddenAt !== null,
    openReports: i.openReports,
    reports: i.reports.map((r) => ({ reason: r.reason, note: r.note, date: r.dateCreated.toISOString() })),
  }));
}

async function mustExist(done: Promise<boolean>): Promise<void> {
  if (!(await done)) throw new NotFoundError(NOT_FOUND);
}

export const setHidden = (db: Db, recipeId: string, hidden: boolean): Promise<void> =>
  mustExist(repo.setRecipeHidden(db, recipeId, hidden));

export async function dismissReports(db: Db, recipeId: string): Promise<void> {
  if (!(await repo.recipeExists(db, recipeId))) throw new NotFoundError(NOT_FOUND);
  await repo.resolveReports(db, recipeId);
}

export const removeRecipe = (db: Db, recipeId: string): Promise<void> =>
  mustExist(repo.deleteRecipeAsAdmin(db, recipeId));

export interface SoftLimits {
  users: number;
  storageBytes: number;
}

/** Warn-only: nothing in the app reads these to refuse anything. */
export async function usage(db: Db, limits: SoftLimits): Promise<z.infer<typeof Usage>> {
  const totals = await repo.usageTotals(db);
  return {
    users: { used: totals.users, limit: limits.users, level: softLimitLevel(totals.users, limits.users) },
    storage: {
      usedBytes: totals.storageBytes,
      limitBytes: limits.storageBytes,
      level: softLimitLevel(totals.storageBytes, limits.storageBytes),
    },
  };
}
