// Reports and the admin's review queue. Who may call these is the server's rule (admin only, apart from
// createReport); nothing here is reachable by a user reading their own data.
import type { ReportReason } from '@tanoor/core/instance';
import { and, count, desc, eq, inArray, isNotNull, or, sql, sum } from 'drizzle-orm';
import type { Executor } from '../client';
import { mediaVariants, recipeReports, recipes, users } from '../schema';

/** One open report on a recipe. The reporter is stored but never returned. */
export interface ReportRow {
  recipeId: string;
  reason: ReportReason;
  note: string | null;
  dateCreated: Date;
}

export interface ModerationItem {
  recipeId: string;
  name: string;
  description: string | null;
  visibility: (typeof recipes.$inferSelect)['visibility'];
  ownerName: string;
  hiddenAt: Date | null;
  openReports: number;
  /** Newest first, at most REASONS_SHOWN. */
  reports: ReportRow[];
}

const REASONS_SHOWN = 20;
const QUEUE_MAX = 100;

/** One report per person and recipe: a repeat changes nothing. */
export async function createReport(
  db: Executor,
  values: { id: string; recipeId: string; reporterUserId: string; reason: ReportReason; note: string | null },
): Promise<void> {
  await db
    .insert(recipeReports)
    .values(values)
    .onConflictDoUpdate({
      target: [recipeReports.recipeId, recipeReports.reporterUserId],
      // A report an admin already resolved is reopened (the recipe may have changed); an open one is left alone.
      set: { reason: values.reason, note: values.note, status: 'open', dateCreated: new Date(), dateResolved: null },
      setWhere: eq(recipeReports.status, 'resolved'),
    });
}

/** Recipes with open reports or hidden by an admin, most reported first. */
export async function listModeration(db: Executor): Promise<ModerationItem[]> {
  const openCount = sql<number>`count(${recipeReports.id}) filter (where ${recipeReports.status} = 'open')::int`;
  const rows = await db
    .select({
      recipeId: recipes.id,
      name: recipes.name,
      description: recipes.description,
      visibility: recipes.visibility,
      ownerName: users.name,
      hiddenAt: recipes.hiddenAt,
      openReports: openCount,
    })
    .from(recipes)
    .innerJoin(users, eq(users.id, recipes.ownerUserId))
    .leftJoin(recipeReports, eq(recipeReports.recipeId, recipes.id))
    .groupBy(recipes.id, users.name)
    .having(or(isNotNull(recipes.hiddenAt), sql`${openCount} > 0`))
    .orderBy(desc(openCount), desc(recipes.dateModified))
    .limit(QUEUE_MAX);
  if (rows.length === 0) return [];
  const reports = await db
    .select({
      recipeId: recipeReports.recipeId,
      reason: recipeReports.reason,
      note: recipeReports.note,
      dateCreated: recipeReports.dateCreated,
    })
    .from(recipeReports)
    .where(
      and(
        eq(recipeReports.status, 'open'),
        inArray(
          recipeReports.recipeId,
          rows.map((r) => r.recipeId),
        ),
      ),
    )
    .orderBy(desc(recipeReports.dateCreated));
  return rows.map((r) => ({ ...r, reports: reports.filter((p) => p.recipeId === r.recipeId).slice(0, REASONS_SHOWN) }));
}

/** Resolves a recipe's open reports. */
export async function resolveReports(db: Executor, recipeId: string): Promise<void> {
  await db
    .update(recipeReports)
    .set({ status: 'resolved', dateResolved: new Date() })
    .where(and(eq(recipeReports.recipeId, recipeId), eq(recipeReports.status, 'open')));
}

/** Hides or unhides; false when there is no such recipe. Hiding resolves the open reports. */
export async function setRecipeHidden(db: Executor, recipeId: string, hidden: boolean): Promise<boolean> {
  const rows = await db
    .update(recipes)
    .set({ hiddenAt: hidden ? new Date() : null })
    .where(eq(recipes.id, recipeId))
    .returning({ id: recipes.id });
  if (rows.length > 0 && hidden) await resolveReports(db, recipeId);
  return rows.length > 0;
}

/** Whatever its owner: only the admin route calls this. The versions, notes and reports go with it. */
export async function deleteRecipeAsAdmin(db: Executor, recipeId: string): Promise<boolean> {
  const rows = await db.delete(recipes).where(eq(recipes.id, recipeId)).returning({ id: recipes.id });
  return rows.length > 0;
}

export async function recipeExists(db: Executor, recipeId: string): Promise<boolean> {
  return (await db.$count(recipes, eq(recipes.id, recipeId))) > 0;
}

/** Accounts and the bytes of stored photo files: what the soft limits measure. */
export async function usageTotals(db: Executor): Promise<{ users: number; storageBytes: number }> {
  const [u] = await db.select({ n: count() }).from(users);
  const [s] = await db.select({ bytes: sum(mediaVariants.bytes) }).from(mediaVariants);
  return { users: u?.n ?? 0, storageBytes: Number(s?.bytes ?? 0) };
}
