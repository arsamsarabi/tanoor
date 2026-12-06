// Recipe version history. Append-only: there is deliberately no update or single-row delete here
// (a trigger refuses UPDATE too); versions leave only with their recipe.
import { and, desc, eq } from 'drizzle-orm';
import type { Executor } from '../client';
import { recipeVersions, users } from '../schema';

export type VersionRow = typeof recipeVersions.$inferSelect;
export type NewVersion = typeof recipeVersions.$inferInsert;

/** A listed version with its editor's name (null once that account is deleted). */
export type VersionListRow = VersionRow & { editorName: string | null };

export async function insertVersion(db: Executor, values: NewVersion): Promise<VersionRow> {
  const [row] = await db.insert(recipeVersions).values(values).returning();
  if (!row) throw new Error('insert returned nothing');
  return row;
}

/** Newest first. */
export async function listVersions(db: Executor, recipeId: string): Promise<VersionListRow[]> {
  const rows = await db
    .select({ version: recipeVersions, editorName: users.name })
    .from(recipeVersions)
    .leftJoin(users, eq(recipeVersions.editorUserId, users.id))
    .where(eq(recipeVersions.recipeId, recipeId))
    .orderBy(desc(recipeVersions.version));
  return rows.map((r) => ({ ...r.version, editorName: r.editorName }));
}

/** One version with its editor's name, like listVersions. */
export async function findVersion(
  db: Executor,
  recipeId: string,
  version: number,
): Promise<VersionListRow | undefined> {
  const [row] = await db
    .select({ version: recipeVersions, editorName: users.name })
    .from(recipeVersions)
    .leftJoin(users, eq(recipeVersions.editorUserId, users.id))
    .where(and(eq(recipeVersions.recipeId, recipeId), eq(recipeVersions.version, version)));
  return row && { ...row.version, editorName: row.editorName };
}
