// Recipe imports. Lists and reads for the API are filtered by owner; the worker reads by id from its job.
import type { ImportFailure, ImportState } from '@tanoor/core/import';
import { and, desc, eq, inArray } from 'drizzle-orm';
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

/** The owner's import of this address that has not finished yet, if any. */
export async function findOpenImport(db: Executor, ownerUserId: string, url: string): Promise<ImportRow | undefined> {
  const [row] = await db
    .select()
    .from(recipeImports)
    .where(
      and(
        eq(recipeImports.ownerUserId, ownerUserId),
        eq(recipeImports.url, url),
        inArray(recipeImports.state, ['pending', 'processing']),
      ),
    )
    .limit(1);
  return row;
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
