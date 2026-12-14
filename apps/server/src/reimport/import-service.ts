// Re-import of the user's export (design decision 3). A recipe is "already here" when the importer owns
// one with its id or identifier; nobody else's row is ever matched or written. Identical content is
// skipped; changed content is skipped, or added as a new version on request. Never a second copy.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveUpload } from '@tanoor/core/archive';
import { ConflictError, ValidationError } from '@tanoor/core/errors';
import { sourceUrl } from '@tanoor/core/import';
import { log } from '@tanoor/core/log';
import {
  COOKING_NOTE_MAX,
  changedFields,
  DOCUMENT_FIELDS,
  mapPhotos,
  mediaIdsOf,
  type RecipeDocument,
  searchColumnsOf,
  toSnapshot,
} from '@tanoor/core/recipes';
import { onHandMatcher } from '@tanoor/core/shopping';
import { type Db, type Executor, repo } from '@tanoor/db';
import { z } from 'zod';
import { type MediaDeps, upload } from '@/media/media-service';
import { ORGANISATION_LIMITS } from '@/organisation/schemas';
import { assertSound, saveDocument } from '@/recipes/recipes-service';
import { StoredDocument } from '@/recipes/snapshot';
import { documentOf } from '@/recipes/view';
import { SHOPPING_LIMITS, ShoppingItemInput, ShoppingListInput } from '@/shopping/schemas';
import { type Bundle, readBundle, readPhotos } from './bundle';
import { addMeals } from './meals';
import type { ImportResult } from './schemas';

export const MAX_IMPORT_BYTES = 1024 ** 3;
const MAX_VERSIONS = 500;

type Result = z.infer<typeof ImportResult>;

const date = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
const names = z.array(z.string()).catch([]);
const fields = z
  .array(z.string())
  .catch([])
  .transform((list) => DOCUMENT_FIELDS.filter((f) => list.includes(f)));

/** One object of recipes.json. `document` is checked with the rules of a save. */
const Entry = z.object({
  id: z.uuid(),
  identifier: z.uuid().optional(),
  document: StoredDocument,
  version: z.int().positive(),
  dateCreated: date,
  dateModified: date,
  isBasedOnUrl: z.string().nullable().catch(null),
  unverifiedFields: fields,
  versions: z.array(z.object({ version: z.int(), dateCreated: date, document: z.unknown() })).catch([]),
  category: z.string().nullable().catch(null),
  tags: names,
  collections: names,
  cookingNote: z.string().max(COOKING_NOTE_MAX).nullable().catch(null),
});
type Entry = z.infer<typeof Entry>;

const ListEntry = ShoppingListInput.strip().extend({
  dateCreated: date.optional().catch(undefined),
  // Absent from exports made before the pantry.
  kind: z.enum(['list', 'pantry']).default('list'),
  itemListElement: z
    .array(ShoppingItemInput.strip().extend({ checked: z.boolean().catch(false) }))
    .max(SHOPPING_LIMITS.items),
});

const nameOf = (raw: unknown): string => {
  const r = z
    .object({ name: z.string().optional(), document: z.object({ name: z.string() }).optional() })
    .safeParse(raw);
  return ((r.success && (r.data.document?.name ?? r.data.name)) || 'Unnamed').slice(0, 200);
};

function sound(doc: RecipeDocument): boolean {
  try {
    assertSound(doc);
    return true;
  } catch (e) {
    if (e instanceof ValidationError) return false;
    throw e;
  }
}

interface Planned {
  entry: Entry;
  /** The importer's own recipe to update; absent for a new one. */
  existing?: repo.RecipeRow;
  /** Media id in the file → the asset here. */
  assets: Map<string, string>;
}

/** Decides what happens to every recipe in the file. Writes nothing. */
async function plan(
  db: Db,
  userId: string,
  bundle: Bundle,
  updateChanged: boolean,
  result: Result,
  /** Filled with the file's recipe id → yours here, for the meals that name it. */
  recipeIds: Map<string, string>,
): Promise<Planned[]> {
  const [mine, assets] = await Promise.all([repo.listOwnRecipes(db, userId), repo.listOwnAssets(db, userId)]);
  const byId = new Map(mine.map((r) => [r.id, r]));
  const byIdentifier = new Map(mine.flatMap((r) => (r.identifier ? [[r.identifier, r] as const] : [])));
  const keyOf = new Map(assets.map((a) => [a.id, a.identifier ?? a.id]));
  const taken = new Set<string>();
  const planned: Planned[] = [];

  for (const raw of bundle.recipes) {
    const parsed = Entry.safeParse(raw);
    if (!parsed.success || !sound(parsed.data.document)) {
      result.recipes.skipped.push({ id: null, name: nameOf(raw), reason: 'unreadable' });
      continue;
    }
    const entry = parsed.data;
    const keys = [entry.id, entry.identifier ?? entry.id];
    const existing = keys.map((k) => byId.get(k) ?? byIdentifier.get(k)).find(Boolean);
    const claims = existing ? [existing.id, ...keys] : keys;
    if (existing) recipeIds.set(entry.id, existing.id);
    const name = entry.document.name;
    if (claims.some((k) => taken.has(k))) {
      result.recipes.skipped.push({ id: existing?.id ?? null, name, reason: 'duplicate' });
      continue;
    }
    for (const k of claims) taken.add(k);
    const reuse = new Map<string, string>();
    if (existing) {
      const stored = StoredDocument.safeParse(documentOf(existing));
      const here = mapPhotos(stored.success ? stored.data : documentOf(existing), (id) => keyOf.get(id) ?? id);
      const theirs = mapPhotos(entry.document, (id) => bundle.photos.get(id) ?? id);
      // A photo the export could not include is not a change.
      const bundled = mapPhotos(entry.document, (id) => bundle.photos.get(id) ?? null);
      if (changedFields(here, theirs).length === 0 || changedFields(here, bundled).length === 0) {
        result.recipes.skipped.push({ id: existing.id, name, reason: 'identical' });
        continue;
      }
      if (!updateChanged) {
        result.recipes.skipped.push({ id: existing.id, name, reason: 'changed' });
        continue;
      }
      for (const id of mediaIdsOf(entry.document)) {
        const key = bundle.photos.get(id) ?? id;
        const have = assets.find((a) => a.recipeId === existing.id && (a.identifier ?? a.id) === key);
        if (have) reuse.set(id, have.id);
      }
    }
    planned.push({ entry, existing, assets: reuse });
  }
  return planned;
}

/** Puts the photos the planned recipes need through the normal upload pipeline. */
async function addPhotos(
  db: Db,
  media: MediaDeps,
  userId: string,
  path: string,
  bundle: Bundle,
  planned: Planned[],
  result: Result,
): Promise<void> {
  const users = new Map<string, Planned[]>();
  for (const p of planned) {
    for (const id of mediaIdsOf(p.entry.document)) {
      if (p.assets.has(id)) continue;
      if (!bundle.photos.has(id)) result.photosLeftOut++;
      else users.set(id, [...(users.get(id) ?? []), p]);
    }
  }
  for await (const photo of readPhotos(path, new Set(users.keys()))) {
    for (const p of users.get(photo.id) ?? []) {
      try {
        // One asset per recipe: an asset is only ever on one.
        const asset = await upload(db, media, userId, photo.bytes, bundle.photos.get(photo.id));
        p.assets.set(photo.id, asset.id);
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        result.photosLeftOut++;
      }
    }
  }
}

type Named = (kind: repo.NamedKind, name: string) => Promise<string | null>;

/** The user's category, tag or collection of that name, made if missing; null when it can't be. */
async function namer(tx: Executor, userId: string): Promise<Named> {
  const kinds = ['categories', 'tags', 'collections'] as const;
  const known = new Map<repo.NamedKind, Map<string, string>>();
  for (const kind of kinds) {
    known.set(kind, new Map((await repo.listNamed(tx, kind, userId)).map((r) => [r.name.toLowerCase(), r.id])));
  }
  return async (kind: repo.NamedKind, raw: string): Promise<string | null> => {
    const name = raw.trim();
    const have = known.get(kind);
    const found = have?.get(name.toLowerCase());
    if (found) return found;
    if (!have || !name || name.length > ORGANISATION_LIMITS.nameLength || have.size >= ORGANISATION_LIMITS.names) {
      return null;
    }
    const { id } = await repo.insertNamed(tx, kind, userId, name);
    have.set(name.toLowerCase(), id);
    return id;
  };
}

/** A new, Private recipe with its history and the importer's own filing of it. */
async function create(tx: Executor, userId: string, p: Planned, named: Named, result: Result): Promise<string> {
  const { entry, assets } = p;
  const here = (doc: RecipeDocument): RecipeDocument => mapPhotos(doc, (id) => assets.get(id) ?? null);
  const document = here(entry.document);
  const older = entry.versions.filter((v) => v.version < entry.version).sort((a, b) => a.version - b.version);
  const history: { document: RecipeDocument; dateCreated: Date }[] = [];
  for (const v of older.slice(-(MAX_VERSIONS - 1))) {
    const parsed = StoredDocument.safeParse(v.document);
    if (parsed.success && sound(parsed.data)) history.push({ document: here(parsed.data), dateCreated: v.dateCreated });
  }
  result.versionsLeftOut += older.length - history.length;
  history.push({ document, dateCreated: entry.dateModified });

  const row = await repo.insertRecipe(tx, {
    id: crypto.randomUUID(),
    identifier: entry.identifier ?? entry.id,
    ownerUserId: userId,
    ...document,
    ...searchColumnsOf(document),
    isBasedOnUrl: entry.isBasedOnUrl ? sourceUrl(entry.isBasedOnUrl) : null,
    unverifiedFields: entry.unverifiedFields,
    version: history.length,
    dateCreated: entry.dateCreated,
    dateModified: entry.dateModified,
  });
  for (const [i, v] of history.entries()) {
    const previous = history[i - 1];
    await repo.insertVersion(tx, {
      id: crypto.randomUUID(),
      recipeId: row.id,
      version: i + 1,
      snapshot: toSnapshot(v.document),
      changedFields: previous ? changedFields(previous.document, v.document) : [],
      editorUserId: userId,
      dateCreated: v.dateCreated,
    });
  }
  await repo.attachAssets(tx, row.id, userId, mediaIdsOf(document));

  const label = async (kind: repo.NamedKind, name: string): Promise<string | null> => {
    const id = await named(kind, name);
    if (!id) result.labelsLeftOut++;
    return id;
  };
  const category = entry.category ? await label('categories', entry.category) : null;
  const tags = new Set<string>();
  for (const name of entry.tags.slice(0, ORGANISATION_LIMITS.tagsPerRecipe)) {
    const id = await label('tags', name);
    if (id) tags.add(id);
  }
  await repo.setLabels(tx, row.id, category, [...tags]);
  for (const name of entry.collections.slice(0, ORGANISATION_LIMITS.names)) {
    const id = await label('collections', name);
    if (id) await repo.addToCollection(tx, id, row.id);
  }
  if (entry.cookingNote) await repo.saveCookingNote(tx, userId, row.id, entry.cookingNote);
  result.recipes.added.push({ id: row.id, name: row.name });
  return row.id;
}

/** The file's content as the next version. Filing, visibility and notes stay as they are. */
async function update(tx: Executor, userId: string, p: Planned, id: string, result: Result): Promise<void> {
  const row = await repo.lockRecipe(tx, id);
  // Deleted since the plan was made: leave it deleted, and say so. Importing again adds it.
  if (!row || row.ownerUserId !== userId) {
    result.recipes.skipped.push({ id: null, name: p.entry.document.name, reason: 'changed' });
    return;
  }
  const attached = new Set(await repo.attachAssets(tx, id, userId, [...p.assets.values()]));
  const after = mapPhotos(p.entry.document, (media) => {
    const asset = p.assets.get(media);
    return asset && attached.has(asset) ? asset : null;
  });
  const saved = await saveDocument(tx, row, after, userId);
  if (saved.version === row.version) {
    result.recipes.skipped.push({ id, name: row.name, reason: 'identical' });
    return;
  }
  // What the file says nobody had checked is still unchecked.
  await repo.updateRecipe(tx, id, userId, { unverifiedFields: p.entry.unverifiedFields });
  result.recipes.updated.push({ id, name: saved.name });
}

type ListItems = z.infer<typeof ListEntry>['itemListElement'];

type PantryPhotos = Map<string, string[]>;

/** The photos of a pantry about to be filled, one asset per item that names one. */
async function addPantryPhotos(
  db: Db,
  media: MediaDeps,
  userId: string,
  path: string,
  bundle: Bundle,
  result: Result,
): Promise<PantryPhotos> {
  const assets: PantryPhotos = new Map();
  const lists = await repo.listShoppingListsForExport(db, userId);
  if (lists.some((l) => l.kind === 'pantry' && l.items.length > 0)) return assets;
  const entry = bundle.lists.map((l) => ListEntry.safeParse(l)).find((l) => l.data?.kind === 'pantry');
  const wanted = new Map<string, number>();
  for (const { image } of entry?.data?.itemListElement ?? []) {
    if (!image) continue;
    if (bundle.photos.has(image)) wanted.set(image, (wanted.get(image) ?? 0) + 1);
    else result.photosLeftOut++;
  }
  for await (const photo of readPhotos(path, new Set(wanted.keys()))) {
    for (let i = 0; i < (wanted.get(photo.id) ?? 0); i++) {
      try {
        const asset = await upload(db, media, userId, photo.bytes, bundle.photos.get(photo.id));
        assets.set(photo.id, [...(assets.get(photo.id) ?? []), asset.id]);
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        result.photosLeftOut++;
      }
    }
  }
  return assets;
}

/** Items sort by dateCreated, and now() is one instant for a whole transaction. */
async function addItems(tx: Executor, listId: string, items: ListItems): Promise<void> {
  const start = Date.now() - items.length;
  for (const [i, values] of items.entries()) {
    await repo.insertShoppingListItem(tx, listId, { ...values, dateCreated: new Date(start + i) });
  }
}

/** The file's pantry fills an empty or missing one; a name with nothing else to say is kept once. */
async function fillPantry(tx: Executor, userId: string, items: ListItems, photos: PantryPhotos): Promise<void> {
  const kept: ListItems = [];
  for (const { checked: _, image, ...item } of items) {
    const photo = image ? (photos.get(image)?.shift() ?? null) : null;
    const bare = !(item.quantity || item.expires || item.location || item.description || photo);
    if (bare && onHandMatcher(kept.map((k) => k.name))(item.name)) continue;
    kept.push({ ...item, image: photo, checked: false });
  }
  await addItems(tx, await repo.ensurePantry(tx, userId), kept);
}

/**
 * A list is added unless the importer already has one of that name, and the pantry only when theirs is
 * empty: both are live, so neither is merged.
 */
async function addLists(
  tx: Executor,
  userId: string,
  raw: unknown[],
  photos: PantryPhotos,
  result: Result,
): Promise<void> {
  const before = await repo.listShoppingListsForExport(tx, userId);
  const lists = before.filter((l) => l.kind === 'list');
  const have = new Set(lists.map((l) => l.name.toLowerCase()));
  let count = lists.length;
  let stocked = before.some((l) => l.kind === 'pantry' && l.items.length > 0);
  for (const item of raw) {
    const parsed = ListEntry.safeParse(item);
    if (!parsed.success) {
      result.shoppingLists.skipped.push({ name: nameOf(item), reason: 'unreadable' });
      continue;
    }
    const { name, kind, dateCreated, itemListElement } = parsed.data;
    if (kind === 'pantry') {
      // An empty pantry holds nothing to bring back.
      if (itemListElement.length === 0) continue;
      if (stocked) {
        result.shoppingLists.skipped.push({ name, reason: 'exists' });
        continue;
      }
      await fillPantry(tx, userId, itemListElement, photos);
      stocked = true;
      result.shoppingLists.added.push(name);
      continue;
    }
    const reason = have.has(name.toLowerCase()) ? 'exists' : count >= SHOPPING_LIMITS.lists ? 'limit' : null;
    if (reason) {
      result.shoppingLists.skipped.push({ name, reason });
      continue;
    }
    const list = await repo.insertShoppingList(tx, userId, name, dateCreated);
    // Only a pantry item has these, whatever the file says.
    await addItems(
      tx,
      list.id,
      itemListElement.map(({ name, quantity, unitText, checked }) => ({ name, quantity, unitText, checked })),
    );
    count++;
    result.shoppingLists.added.push(name);
  }
}

export interface ImportDeps {
  db: Db;
  media: MediaDeps;
}

export interface Importer {
  /** The caller has checked the session and the content type. */
  run(
    body: ReadableStream<Uint8Array> | null,
    contentLength: number | null,
    userId: string,
    updateChanged: boolean,
  ): Promise<Result>;
}

/** One import at a time per user: two at once could add the same recipe twice. */
export function createImporter({ db, media }: ImportDeps, maxBytes: number = MAX_IMPORT_BYTES): Importer {
  const busy = new Set<string>();
  const tooLarge = (): ValidationError =>
    new ValidationError(`That export is over ${Math.max(1, Math.round(maxBytes / 1024 ** 2))} MB.`);
  return {
    async run(
      body: ReadableStream<Uint8Array> | null,
      contentLength: number | null,
      userId: string,
      updateChanged: boolean,
    ): Promise<Result> {
      if (busy.has(userId)) throw new ConflictError('An import is already running. Wait for it to finish.');
      busy.add(userId);
      let dir: string | undefined;
      try {
        if (!body) throw new ValidationError('Send the export file as the request body.');
        if (contentLength !== null && contentLength > maxBytes) throw tooLarge();
        dir = await mkdtemp(join(tmpdir(), 'tanoor-import-'));
        const path = join(dir, 'upload.tar.gz');
        await saveUpload(body, path, maxBytes, tooLarge);
        const bundle = await readBundle(path);
        const result: Result = {
          recipes: { added: [], updated: [], skipped: [] },
          shoppingLists: { added: [], skipped: [] },
          meals: { added: 0, alreadyThere: 0, namedOnly: 0, skipped: [] },
          photosLeftOut: 0,
          versionsLeftOut: 0,
          labelsLeftOut: 0,
        };
        const recipeIds = new Map<string, string>();
        const planned = await plan(db, userId, bundle, updateChanged, result, recipeIds);
        // Photos first: if anything later fails they are unattached, and the daily sweep removes them.
        await addPhotos(db, media, userId, path, bundle, planned, result);
        const pantryPhotos = await addPantryPhotos(db, media, userId, path, bundle, result);
        await db.transaction(async (tx) => {
          const named = await namer(tx, userId);
          for (const p of planned) {
            if (p.existing) await update(tx, userId, p, p.existing.id, result);
            else recipeIds.set(p.entry.id, await create(tx, userId, p, named, result));
          }
          await addLists(tx, userId, bundle.lists, pantryPhotos, result);
          await addMeals(tx, userId, bundle.meals, recipeIds, result.meals);
        });
        log.info('export imported', {
          userId,
          added: result.recipes.added.length,
          updated: result.recipes.updated.length,
          skipped: result.recipes.skipped.length,
          lists: result.shoppingLists.added.length,
          meals: result.meals.added,
        });
        return result;
      } finally {
        busy.delete(userId);
        if (dir) await rm(dir, { recursive: true, force: true });
      }
    },
  };
}
