// Organisation rules on top of the repositories. Every row here belongs to one user; anything that isn't
// the caller's is "not found", never "forbidden", like recipes.
import type { z } from '@hono/zod-openapi';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { type Permission, permissionFor, strongest } from '@tanoor/core/households';
import { type Db, repo } from '@tanoor/db';
import { getRecipe } from '@/recipes/recipes-service';
import { ORGANISATION_LIMITS, type Organisation } from './schemas';

export type Kind = repo.NamedKind;
const SINGULAR: Record<Kind, string> = { categories: 'category', tags: 'tag', collections: 'collection' };

const notFound = (kind: Kind): NotFoundError => new NotFoundError(`${SINGULAR[kind]} not found`);
const duplicate = (kind: Kind, name: string): ConflictError =>
  new ConflictError(`You already have a ${SINGULAR[kind]} called "${name}".`);

export const listNamed = (db: Db, kind: Kind, userId: string): Promise<repo.NamedRow[]> =>
  repo.listNamed(db, kind, userId);

export async function createNamed(db: Db, kind: Kind, userId: string, name: string): Promise<repo.NamedRow> {
  if ((await repo.countNamed(db, kind, userId)) >= ORGANISATION_LIMITS.names) {
    throw new ValidationError(`You can have up to ${ORGANISATION_LIMITS.names} ${kind}.`);
  }
  try {
    return await repo.insertNamed(db, kind, userId, name);
  } catch (e) {
    throw repo.isUniqueViolation(e) ? duplicate(kind, name) : e;
  }
}

export async function getNamed(db: Db, kind: Kind, userId: string, id: string): Promise<repo.NamedRow> {
  const row = (await repo.listNamed(db, kind, userId)).find((r) => r.id === id);
  if (!row) throw notFound(kind);
  return row;
}

/** The user's own collection, or one shared with a household of theirs, else not found. */
export async function getCollection(
  db: Db,
  userId: string,
  id: string,
): Promise<repo.NamedRow & { ownerUserId: string | null }> {
  const row = await repo.findCollectionFor(db, id, userId);
  if (!row) throw notFound('collections');
  return row;
}

/** What the user may do with a collection getCollection let them have. */
export async function collectionPermission(
  db: Db,
  userId: string,
  row: { id: string; ownerUserId: string | null },
): Promise<Permission> {
  if (row.ownerUserId === userId) return 'WritePermission';
  const grants = await repo.collectionGrantsFor(db, row.id, userId);
  return strongest(grants.map((g) => permissionFor('collection', g.role, g.permissions)));
}

/** getCollection, and the user may change what is in it. */
async function writableCollection(
  db: Db,
  userId: string,
  id: string,
): Promise<repo.NamedRow & { ownerUserId: string | null }> {
  const row = await getCollection(db, userId, id);
  if ((await collectionPermission(db, userId, row)) !== 'WritePermission') {
    throw new ForbiddenError("You can't change this collection.");
  }
  return row;
}

export async function renameNamed(
  db: Db,
  kind: Kind,
  userId: string,
  id: string,
  name: string,
): Promise<repo.NamedRow> {
  try {
    if (!(await repo.renameNamed(db, kind, id, userId, name))) throw notFound(kind);
  } catch (e) {
    throw repo.isUniqueViolation(e) ? duplicate(kind, name) : e;
  }
  return getNamed(db, kind, userId, id);
}

export async function deleteNamed(db: Db, kind: Kind, userId: string, id: string): Promise<void> {
  if (!(await repo.deleteNamed(db, kind, id, userId))) throw notFound(kind);
}

async function organisationOf(db: Db, row: repo.RecipeRow, userId: string): Promise<z.infer<typeof Organisation>> {
  const own = row.ownerUserId === userId;
  const [category, tags, collections, isFavourite, reaching] = await Promise.all([
    own ? repo.categoryOf(db, row.categoryId) : null,
    own ? repo.tagsOf(db, row.id) : [],
    repo.collectionsHolding(db, userId, row.id),
    repo.isFavourite(db, userId, row.id),
    repo.collectionGrantsReaching(db, userId, row.id, row.ownerUserId),
  ]);
  const writable = reaching.filter((g) => permissionFor('collection', g.role, g.permissions) === 'WritePermission');
  // One entry each, however many households reach it.
  const sharedCollections = [
    ...new Map(writable.map(({ id, name, ownerName, holds }) => [id, { id, name, ownerName, holds }])).values(),
  ];
  return { category, tags, collections, sharedCollections, isFavourite };
}

/** Readable recipes only. Labels are shown to the owner alone. */
export async function getOrganisation(db: Db, recipeId: string, userId: string): Promise<z.infer<typeof Organisation>> {
  return organisationOf(db, await getRecipe(db, recipeId, userId), userId);
}

/** Owner only. Writes no version and leaves dateModified alone: filing a recipe isn't editing it. */
export async function setLabels(
  db: Db,
  recipeId: string,
  userId: string,
  labels: { categoryId: string | null; tagIds: string[] },
): Promise<z.infer<typeof Organisation>> {
  const row = await getRecipe(db, recipeId, userId);
  if (row.ownerUserId !== userId) throw new NotFoundError('Recipe not found');
  const tagIds = [...new Set(labels.tagIds)];
  const [tags, categories] = await Promise.all([
    repo.ownedNamed(db, 'tags', userId, tagIds),
    labels.categoryId ? repo.ownedNamed(db, 'categories', userId, [labels.categoryId]) : [],
  ]);
  // Someone else's id looks the same as one that doesn't exist.
  if (tags.length !== tagIds.length || (labels.categoryId && categories.length === 0)) {
    throw new NotFoundError('category or tag not found');
  }
  await db.transaction((tx) => repo.setLabels(tx, recipeId, labels.categoryId, tagIds));
  return getOrganisation(db, recipeId, userId);
}

/** Saves a link, not a copy: no recipe and no adaptation is created. The recipe must be readable by the user. */
export async function addToCollection(db: Db, userId: string, collectionId: string, recipeId: string): Promise<void> {
  const collection = await writableCollection(db, userId, collectionId);
  const recipe = await getRecipe(db, recipeId, userId);
  // Putting the owner's recipe in would share what they didn't choose to, now or once they make it Private.
  if (collection.ownerUserId !== userId && recipe.ownerUserId === collection.ownerUserId)
    throw new ForbiddenError('Only its owner can add that recipe to this collection.');
  await repo.addToCollection(db, collectionId, recipeId);
}

export async function removeFromCollection(
  db: Db,
  userId: string,
  collectionId: string,
  recipeId: string,
): Promise<void> {
  await writableCollection(db, userId, collectionId);
  await repo.removeFromCollection(db, collectionId, recipeId);
}

/** Favouriting needs a readable recipe; un-favouriting never fails, so a recipe that went Private can still be let go. */
export async function setFavourite(db: Db, userId: string, recipeId: string, on: boolean): Promise<void> {
  if (on) await getRecipe(db, recipeId, userId);
  await repo.setFavourite(db, userId, recipeId, on);
}
