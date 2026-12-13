// Asking for an import: the row and its job are written in one transaction (ARCH §8.4); the worker does
// the fetching. Every read is the owner's own.
import type { z } from '@hono/zod-openapi';
import { NotFoundError, ValidationError } from '@tanoor/core/errors';
import { sourceUrl } from '@tanoor/core/import';
import { type Db, type Executor, repo } from '@tanoor/db';
import type { RecipeImport } from './schemas';

/** Enqueues the import job on `tx`, so it commits or rolls back with the row. */
export type EnqueueImport = (tx: Executor, importId: string) => Promise<void>;

/** An unfinished import older than this is taken for lost and marked failed. */
const OPEN_FOR_MS = 15 * 60 * 1000;
/** Imports one account may have unfinished at once, so it can't fill the worker's queue. */
export const MAX_OPEN_IMPORTS = 3;
const LISTED = 20;

const closeStale = (db: Executor, userId: string): Promise<void> =>
  repo.failStaleImports(db, userId, new Date(Date.now() - OPEN_FOR_MS));

export async function importView(db: Executor, row: repo.ImportRow): Promise<z.infer<typeof RecipeImport>> {
  const recipe = row.recipeId ? await repo.findRecipe(db, row.recipeId) : undefined;
  return {
    id: row.id,
    url: row.url,
    state: row.state,
    failure: row.failure,
    recipeId: row.recipeId,
    recipeName: recipe?.name ?? null,
    dateCreated: row.dateCreated.toISOString(),
  };
}

/** Null when the account already has MAX_OPEN_IMPORTS unfinished. */
export async function requestImport(
  db: Db,
  enqueue: EnqueueImport,
  userId: string,
  address: string,
): Promise<repo.ImportRow | null> {
  const url = sourceUrl(address);
  if (!url) throw new ValidationError('Enter a web address that starts with http:// or https://.');
  return db.transaction(async (tx) => {
    await repo.lockImportsOf(tx, userId);
    await closeStale(tx, userId);
    const open = await repo.listOpenImports(tx, userId);
    const same = open.find((i) => i.url === url);
    if (same) return same;
    if (open.length >= MAX_OPEN_IMPORTS) return null;
    const row = await repo.insertImport(tx, { id: crypto.randomUUID(), ownerUserId: userId, url });
    await enqueue(tx, row.id);
    return row;
  });
}

export async function getImport(db: Db, id: string, userId: string): Promise<repo.ImportRow> {
  await closeStale(db, userId);
  const row = await repo.findImport(db, id);
  if (!row || row.ownerUserId !== userId) throw new NotFoundError('Import not found');
  return row;
}

export async function listImports(db: Db, userId: string): Promise<repo.ImportRow[]> {
  await closeStale(db, userId);
  return repo.listImports(db, userId, LISTED);
}
