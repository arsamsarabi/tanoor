// Whole-instance backup and restore (E06). Dumps rows by Drizzle property names (dates become ISO strings
// in JSON) and replaces them in one transaction. Sessions, verifications and invites are never saved:
// restoring clears them, so everyone signs in again.
import { sql } from 'drizzle-orm';
import type { Db, Executor, Tx } from '../client';
import {
  accounts,
  cookingNotes,
  instanceSettings,
  mediaAssets,
  mediaVariants,
  recipes,
  recipeVersions,
  userPreferences,
  users,
} from '../schema';

/** Dependency order: each table only refers to tables before it. */
const TABLES = {
  users,
  accounts,
  instance_settings: instanceSettings,
  user_preferences: userPreferences,
  recipes,
  recipe_versions: recipeVersions,
  media_assets: mediaAssets,
  media_variants: mediaVariants,
  cooking_notes: cookingNotes,
} as const;

export type BackupTable = keyof typeof TABLES;
export const BACKUP_TABLES = Object.keys(TABLES) as BackupTable[];
export type BackupRows = Record<BackupTable, Record<string, unknown>[]>;

/** How many migrations this database has applied; a backup restores only into the same schema. */
export async function countMigrations(db: Executor): Promise<number> {
  const res = await db.execute<{ n: number }>(sql`select count(*)::int as n from drizzle.__drizzle_migrations`);
  return res.rows[0]?.n ?? 0;
}

/** Every row of every backed-up table, from one consistent snapshot. */
export function dumpTables(db: Db): Promise<{ rows: BackupRows; migrations: number }> {
  return db.transaction(
    async (tx) => {
      const rows = {} as BackupRows;
      for (const name of BACKUP_TABLES) rows[name] = await tx.select().from(TABLES[name]);
      return { rows, migrations: await countMigrations(tx) };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

const BATCH = 500;

/**
 * Replaces the whole instance with `rows`, inside the caller's transaction (a failure there rolls back to
 * the old data). The rows must already be validated; they carry Date objects for timestamps.
 */
export async function replaceInstance(tx: Tx, rows: BackupRows): Promise<Record<BackupTable, number>> {
  await tx.execute(
    sql`truncate table users, accounts, instance_settings, user_preferences, recipes, recipe_versions, media_assets, media_variants, cooking_notes, sessions, verifications, invites cascade`,
  );
  const counts = {} as Record<BackupTable, number>;
  for (const name of BACKUP_TABLES) {
    const list = rows[name];
    for (let i = 0; i < list.length; i += BATCH) {
      // The row shapes were validated against these tables' columns, so the cast holds.
      await tx.insert(TABLES[name]).values(list.slice(i, i + BATCH) as never);
    }
    counts[name] = list.length;
  }
  return counts;
}
