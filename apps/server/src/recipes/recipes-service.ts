// Recipe rules on top of the repositories. Versions (Decision 5): every content change locks the row,
// compares documents and, when anything differs, updates the row and appends version n+1 in one
// transaction; a save that changes nothing writes nothing. A recipe the caller may not read, or an
// edit to someone else's, is "not found", never "forbidden", so ids don't confirm what exists.
import type { z } from '@hono/zod-openapi';
import { ConflictError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import type { Visibility } from '@tanoor/core/instance';
import {
  adaptationOf,
  assertCoverFor,
  canLinkOriginal,
  canRead,
  changedFields,
  documentProblems,
  publishedAt,
  type RecipeDocument,
  toSnapshot,
  totalTime,
} from '@tanoor/core/recipes';
import { type Db, type Executor, repo } from '@tanoor/db';
import type { Recipe, RecipeEdit, RecipeInput } from './schemas';
import { documentOf, type Original, recipeView } from './view';

type Row = repo.RecipeRow;
type Input = z.infer<typeof RecipeInput>;

export const NOT_FOUND = 'Recipe not found';
export const STALE = 'This recipe changed since you opened it. Reload to see the latest version.';

const notFound = (): NotFoundError => new NotFoundError(NOT_FOUND);

/**
 * A blank total time is prep plus cook (Decision 3). A total that still equals the old prep plus cook
 * was worked out, so it follows them; an author's own total stays as given.
 */
function withTotalTime(doc: RecipeDocument, before?: RecipeDocument): RecipeDocument {
  const derived =
    doc.totalTime === null || (before !== undefined && doc.totalTime === totalTime({ ...before, totalTime: null }));
  return derived ? { ...doc, totalTime: totalTime({ ...doc, totalTime: null }) } : doc;
}

function assertSound(doc: RecipeDocument): void {
  const problems = documentProblems(doc);
  if (problems.length === 0) return;
  const what = { duplicate_id: 'repeats an id', too_many: 'has too many entries', duplicate_label: 'repeats a name' };
  throw new ValidationError(problems.map((p) => `${p.field} ${what[p.code]}`).join('; '));
}

/** The response shape, with the author's name and the original only when canLinkOriginal allows. */
export async function present(db: Executor, row: Row, viewerId: string | null): Promise<z.infer<typeof Recipe>> {
  const author = (await repo.findUserName(db, row.ownerUserId)) ?? '';
  let original: Original | null | undefined;
  if (row.parentRecipeId) {
    const parent = await repo.findRecipe(db, row.parentRecipeId);
    original =
      parent && canLinkOriginal(parent, viewerId)
        ? { row: parent, author: (await repo.findUserName(db, parent.ownerUserId)) ?? '' }
        : null;
  }
  return recipeView(row, viewerId, author, original);
}

/** Inserts a Private recipe and its version 1. */
export async function insertNew(
  tx: Executor,
  ownerUserId: string,
  document: RecipeDocument,
  lineage: { parentRecipeId: string; adaptedFromVersionId: string } | null = null,
): Promise<Row> {
  const row = await repo.insertRecipe(tx, { id: crypto.randomUUID(), ownerUserId, ...document, ...lineage });
  await repo.insertVersion(tx, {
    id: crypto.randomUUID(),
    recipeId: row.id,
    version: 1,
    snapshot: toSnapshot(document),
    changedFields: [],
    editorUserId: ownerUserId,
  });
  return row;
}

export async function createRecipe(db: Db, userId: string, input: Input): Promise<Row> {
  const doc = withTotalTime({ ...input, image: null });
  assertSound(doc);
  return db.transaction((tx) => insertNew(tx, userId, doc));
}

/** Readable by the viewer (canRead), else not found. */
export async function getRecipe(db: Executor, id: string, viewerId: string | null): Promise<Row> {
  const row = await repo.findRecipe(db, id);
  if (!row || !canRead(row, viewerId)) throw notFound();
  return row;
}

/** The locked row, when the user owns it. Call inside a transaction. */
async function lockOwn(tx: Executor, id: string, userId: string): Promise<Row> {
  const row = await repo.lockRecipe(tx, id);
  if (!row || row.ownerUserId !== userId) throw notFound();
  return row;
}

/** Writes `after` as version n+1 when it differs from the row; otherwise leaves everything as it was. */
export async function saveDocument(tx: Executor, row: Row, after: RecipeDocument, editorUserId: string): Promise<Row> {
  const changed = changedFields(documentOf(row), after);
  if (changed.length === 0) return row;
  const version = row.version + 1;
  const updated = await repo.updateRecipe(tx, row.id, row.ownerUserId, { ...after, version, dateModified: new Date() });
  if (!updated) throw notFound();
  await repo.insertVersion(tx, {
    id: crypto.randomUUID(),
    recipeId: row.id,
    version,
    snapshot: toSnapshot(after),
    changedFields: changed,
    editorUserId,
  });
  return updated;
}

export async function editRecipe(db: Db, id: string, userId: string, edit: z.infer<typeof RecipeEdit>): Promise<Row> {
  const { version, ...input } = edit;
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, id, userId);
    if (row.version !== version) throw new ConflictError(STALE);
    const after = withTotalTime({ ...input, image: row.image }, documentOf(row));
    assertSound(after);
    return saveDocument(tx, row, after, userId);
  });
}

export async function deleteRecipe(db: Db, id: string, userId: string): Promise<void> {
  if (!(await repo.deleteRecipe(db, id, userId))) throw notFound();
}

export const listLibrary = (db: Db, userId: string, filter: repo.RecipeFilter): Promise<Row[]> =>
  repo.listRecipesByOwner(db, userId, filter);

/** Not a version: visibility isn't part of the document, so dateModified stays too. */
export async function setVisibility(db: Db, id: string, userId: string, visibility: Visibility): Promise<Row> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, id, userId);
    assertCoverFor(visibility, row.image);
    if (row.visibility === visibility) return row;
    const datePublished = publishedAt(row.datePublished, row.visibility, visibility, new Date());
    const updated = await repo.updateRecipe(tx, id, userId, { visibility, datePublished });
    if (!updated) throw notFound();
    return updated;
  });
}

/** Sets or clears the cover (a media id), as a new version. P1-E03's upload route calls it. */
export async function setRecipeImage(db: Db, id: string, userId: string, image: string | null): Promise<Row> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, id, userId);
    assertCoverFor(row.visibility, image);
    return saveDocument(tx, row, { ...documentOf(row), image }, userId);
  });
}

/** Owner only, newest first. */
export async function listHistory(db: Db, id: string, userId: string): Promise<repo.VersionListRow[]> {
  await getOwn(db, id, userId);
  return repo.listVersions(db, id);
}

/** Owner only: one version with its editor's name. */
export async function getVersion(db: Db, id: string, userId: string, version: number): Promise<repo.VersionListRow> {
  await getOwn(db, id, userId);
  const row = await repo.findVersion(db, id, version);
  if (!row) throw notFound();
  return { ...row, editorName: row.editorUserId ? ((await repo.findUserName(db, row.editorUserId)) ?? null) : null };
}

async function getOwn(db: Executor, id: string, userId: string): Promise<Row> {
  const row = await repo.findRecipe(db, id);
  if (!row || row.ownerUserId !== userId) throw notFound();
  return row;
}

/** A Private copy, owned by the adapter, of any recipe they can read; it records the original and its version. */
export async function adaptRecipe(db: Db, id: string, userId: string): Promise<Row> {
  return db.transaction(async (tx) => {
    const parent = await getRecipe(tx, id, userId);
    const from = await repo.findVersion(tx, id, parent.version);
    if (!from) throw new Error(`recipe ${id} has no version ${parent.version}`);
    const copy = adaptationOf({ id, versionId: from.id, document: documentOf(parent) });
    return insertNew(tx, userId, copy.document, {
      parentRecipeId: copy.parentRecipeId,
      adaptedFromVersionId: copy.adaptedFromVersionId,
    });
  });
}
