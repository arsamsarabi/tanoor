// Recipe rules on top of the repositories. Versions (Decision 5): every content change locks the row,
// compares documents and, when anything differs, updates the row and appends version n+1 in one
// transaction; a save that changes nothing writes nothing. A recipe the caller may not read, or an
// edit to someone else's, is "not found", never "forbidden", so ids don't confirm what exists.
import type { z } from '@hono/zod-openapi';
import { ConflictError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { sourceUrl } from '@tanoor/core/import';
import type { Visibility } from '@tanoor/core/instance';
import {
  adaptationOf,
  canLinkOriginal,
  canRead,
  canVerify,
  changedFields,
  documentProblems,
  keepPhotos,
  mediaIdsOf,
  NO_REACH,
  publishedAt,
  type Reach,
  type RecipeDocument,
  searchColumnsOf,
  toSnapshot,
  uncheckedAfterEdit,
} from '@tanoor/core/recipes';
import { type Db, type Executor, repo } from '@tanoor/db';
import type { Recipe, RecipeCreate, RecipeEdit } from './schemas';
import { StoredDocument } from './snapshot';
import { documentOf, type Original, recipeView } from './view';

type Row = repo.RecipeRow;
type Create = z.infer<typeof RecipeCreate>;

const NOT_FOUND = 'Recipe not found';
export const STALE = 'This recipe changed since you opened it. Reload to see the latest version.';

const notFound = (): NotFoundError => new NotFoundError(NOT_FOUND);
export const PHOTO_UNAVAILABLE = "One of these photos can't be used here. Upload it again.";

/** Attaches every photo the document names to the recipe: each must be the user's own, and not on another recipe. */
async function attachPhotos(tx: Executor, recipeId: string, userId: string, doc: RecipeDocument): Promise<void> {
  const ids = mediaIdsOf(doc);
  const attached = await repo.attachAssets(tx, recipeId, userId, ids);
  if (attached.length !== ids.length) throw new ValidationError(PHOTO_UNAVAILABLE);
}

export function assertSound(doc: RecipeDocument): void {
  const problems = documentProblems(doc);
  if (problems.length === 0) return;
  const what = { duplicate_id: 'repeats an id', too_many: 'has too many entries', duplicate_label: 'repeats a name' };
  throw new ValidationError(problems.map((p) => `${p.field} ${what[p.code]}`).join('; '));
}

/** The response shape, with the author's name and the original only when canLinkOriginal allows. */
export async function present(db: Executor, row: Row, viewerId: string | null): Promise<z.infer<typeof Recipe>> {
  const author = (await repo.findAuthor(db, row.ownerUserId)) ?? { name: '', handle: null };
  let original: Original | null | undefined;
  if (row.parentRecipeId) {
    const parent = await repo.findRecipe(db, row.parentRecipeId);
    original =
      parent && canLinkOriginal(parent, viewerId, await reachFor(db, parent, viewerId))
        ? { row: parent, author: (await repo.findUserName(db, parent.ownerUserId)) ?? '' }
        : null;
  }
  return recipeView(row, viewerId, author, original);
}

export async function createRecipe(db: Db, userId: string, input: Create): Promise<Row> {
  const { isBasedOnUrl, ...doc }: Create = input;
  const url = isBasedOnUrl ? sourceUrl(isBasedOnUrl) : null;
  if (isBasedOnUrl && !url) throw new ValidationError('The source address must be a web link.');
  assertSound(doc);
  return db.transaction(async (tx) => {
    const row = await repo.insertRecipeWithHistory(tx, userId, doc, { isBasedOnUrl: url });
    await attachPhotos(tx, row.id, userId, doc);
    return row;
  });
}

/** Marks an import as checked by its owner. Writes no version: the document doesn't change. */
export async function verifyRecipe(db: Db, id: string, userId: string): Promise<Row> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, id, userId);
    if (!canVerify(documentOf(row))) {
      throw new ValidationError('Add at least one ingredient and one step before marking this as checked.');
    }
    const updated = await repo.updateRecipe(tx, id, userId, { unverifiedFields: [], unparsedIngredientIds: [] });
    if (!updated) throw notFound();
    return updated;
  });
}

/**
 * What reaches the viewer beyond the recipe's visibility: a household grant, or a follow of its owner when it
 * is a Followers recipe. Never needed for their own recipes, never true for a visitor.
 */
export async function reachFor(db: Executor, row: Row, viewerId: string | null): Promise<Reach> {
  if (viewerId === null || row.ownerUserId === viewerId) return NO_REACH;
  return {
    granted: await repo.isRecipeGranted(db, row.id, viewerId),
    follows: row.visibility === 'followers' && (await repo.isFollowing(db, viewerId, row.ownerUserId)),
  };
}

/** core's canRead for a loaded row, household grants and follows included. */
export async function mayRead(db: Executor, row: Row, viewerId: string | null): Promise<boolean> {
  return canRead(row, viewerId, await reachFor(db, row, viewerId));
}

/** Readable by the viewer, else not found. */
export async function getRecipe(db: Executor, id: string, viewerId: string | null): Promise<Row> {
  const row = await repo.findRecipe(db, id);
  if (!row || !(await mayRead(db, row, viewerId))) throw notFound();
  return row;
}

/** An admin judging a report may also open a shared recipe that is hidden (never a Private one). */
export async function adminMayReview(db: Executor, row: Row, viewerId: string | null): Promise<boolean> {
  return Boolean(
    row.hiddenAt && row.visibility !== 'private' && viewerId && (await repo.findUserRole(db, viewerId)) === 'admin',
  );
}

/** For GET /recipes/{id} only: getRecipe, plus the admin's review allowance. */
export async function getRecipeForReading(db: Executor, id: string, viewerId: string | null): Promise<Row> {
  const row = await repo.findRecipe(db, id);
  if (!row) throw notFound();
  if ((await mayRead(db, row, viewerId)) || (await adminMayReview(db, row, viewerId))) return row;
  throw notFound();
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
  const updated = await repo.updateRecipe(tx, row.id, row.ownerUserId, {
    ...after,
    ...uncheckedAfterEdit(row, documentOf(row), after, changed),
    ...searchColumnsOf(after),
    version,
    dateModified: new Date(),
  });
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
    const after: RecipeDocument = input;
    assertSound(after);
    await attachPhotos(tx, id, userId, after);
    return saveDocument(tx, row, after, userId);
  });
}

/**
 * Restore: writes an old version's document to the live recipe as version n+1; history is only added to.
 * A photo that is gone, or now on another recipe, is left out. `currentVersion` is the save's optimistic lock.
 */
export async function restoreVersion(
  db: Db,
  id: string,
  userId: string,
  version: number,
  currentVersion: number,
): Promise<Row> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, id, userId);
    if (row.version !== currentVersion) throw new ConflictError(STALE);
    const stored = await repo.findVersion(tx, id, version);
    if (!stored) throw notFound();
    const parsed = StoredDocument.safeParse(stored.snapshot.document);
    if (!parsed.success) throw new ValidationError("This version can't be restored.");
    const attached = await repo.attachAssets(tx, id, userId, mediaIdsOf(parsed.data));
    const after = keepPhotos(parsed.data, attached);
    assertSound(after);
    return saveDocument(tx, row, after, userId);
  });
}

export async function deleteRecipe(db: Db, id: string, userId: string): Promise<void> {
  if (!(await repo.deleteRecipe(db, id, userId))) throw notFound();
}

/** Not a version: visibility isn't part of the document, so dateModified stays too. */
export async function setVisibility(db: Db, id: string, userId: string, visibility: Visibility): Promise<Row> {
  return db.transaction(async (tx) => {
    const row = await lockOwn(tx, id, userId);
    if (row.visibility === visibility) return row;
    const datePublished = publishedAt(row.datePublished, row.visibility, visibility, new Date());
    const updated = await repo.updateRecipe(tx, id, userId, { visibility, datePublished });
    if (!updated) throw notFound();
    return updated;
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
  return row;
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
    return repo.insertRecipeWithHistory(tx, userId, copy.document, {
      parentRecipeId: copy.parentRecipeId,
      adaptedFromVersionId: copy.adaptedFromVersionId,
      // The source stays credited, and what nobody has checked is still unchecked in the copy.
      isBasedOnUrl: parent.isBasedOnUrl,
      unverifiedFields: parent.unverifiedFields,
      unparsedIngredientIds: parent.unparsedIngredientIds,
    });
  });
}
