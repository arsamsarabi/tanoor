// Recipe imports. Lists and reads for the API are filtered by owner; the worker reads by id from its job.
import type { ImportFailure, ImportState } from '@tanoor/core/import';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { recipeImports } from '../schema';

export type ImportRow = typeof recipeImports.$inferSelect;

export async function insertImport(db: Executor, values: typeof recipeImports.$inferInsert): Promise<ImportRow> {
  const [row] = await db.insert(recipeImports).values(values).returning();
  if (!row) throw new Error('insert returned nothing');
  return row;
}

export async function findImport(db: Executor, id: string): Promise<ImportRow | undefined> {
  return (await db.select().from(recipeImports).where(eq(recipeImports.id, id)))[0];
}

/** Holds the row until the transaction ends, so two deliveries of one job can't both make a recipe. */
export async function lockImport(db: Executor, id: string): Promise<ImportRow | undefined> {
  return (await db.select().from(recipeImports).where(eq(recipeImports.id, id)).for('update'))[0];
}

const open = (ownerUserId: string): ReturnType<typeof and> =>
  and(eq(recipeImports.ownerUserId, ownerUserId), inArray(recipeImports.state, ['pending', 'processing']));

/** One request at a time per owner until the transaction ends, so the duplicate and cap checks hold. */
export async function lockImportsOf(tx: Executor, ownerUserId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`recipe_imports:${ownerUserId}`}))`);
}

/** Closes the owner's unfinished imports started before `before`: their job is taken for lost. */
export async function failStaleImports(db: Executor, ownerUserId: string, before: Date): Promise<void> {
  await db
    .update(recipeImports)
    .set({ state: 'failed', failure: 'unreachable' })
    .where(and(open(ownerUserId), lt(recipeImports.dateCreated, before)));
}

/** The owner's imports that have not finished yet, newest first. */
export function listOpenImports(db: Executor, ownerUserId: string): Promise<ImportRow[]> {
  return db.select().from(recipeImports).where(open(ownerUserId)).orderBy(desc(recipeImports.dateCreated));
}

/** Newest first. */
export function listImports(db: Executor, ownerUserId: string, limit: number): Promise<ImportRow[]> {
  return db
    .select()
    .from(recipeImports)
    .where(eq(recipeImports.ownerUserId, ownerUserId))
    .orderBy(desc(recipeImports.dateCreated), desc(recipeImports.id))
    .limit(limit);
}

export async function setImport(
  db: Executor,
  id: string,
  values: { state: ImportState; failure?: ImportFailure | null; recipeId?: string },
): Promise<void> {
  await db.update(recipeImports).set(values).where(eq(recipeImports.id, id));
}
