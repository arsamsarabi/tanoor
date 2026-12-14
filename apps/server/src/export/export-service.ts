// The per-user export bundle (E06 Decisions 16-19, docs/product/export-format.md): `manifest.json`,
// `recipes.json`, `shopping-lists.json`, `meal-plan.json` and the stored original of every photo on the user's own
// recipes. Only the user's own data goes in: no other account's recipes, notes, names or editor ids, and `isBasedOn` only where
// canLinkOriginal allows it. The bundle must stay readable without this server.
import type { Readable } from 'node:stream';
import { gzipStream, sha256Hex, type TarFile, tarChunks } from '@tanoor/core/archive';
import { log } from '@tanoor/core/log';
import {
  canLinkOriginal,
  mediaIdsOf,
  type RecipeDocument,
  toSchemaOrgRecipe,
  withPhotoFields,
} from '@tanoor/core/recipes';
import { type Db, repo } from '@tanoor/db';
import type { MediaStorage } from '@tanoor/media';
import { version } from '@/http/openapi';
import { linkedRecipes } from '@/meal-plan';
import { documentOf, grantedFor } from '@/recipes';

export const EXPORT_FORMAT = 'tanoor-export';
export const EXPORT_FORMAT_VERSION = 1;

export interface ExportDeps {
  db: Db;
  storage: MediaStorage;
  /** TANOOR_URL, for the JSON-LD isBasedOn link of an original this user may see. */
  appUrl: string;
}

const enc = new TextEncoder();
const fileOf = (id: string): string => `media/${id}.webp`;

export async function createExport(
  { db, storage, appUrl }: ExportDeps,
  userId: string,
  now: Date = new Date(),
): Promise<{ filename: string; body: Readable }> {
  const profile = await repo.findProfile(db, userId);
  const owner = profile?.name ?? '';
  const lists = await repo.listShoppingListsForExport(db, userId);
  // A household member may have taken the photo of something in your pantry.
  const pantryPhotos = lists.flatMap((l) => l.items.flatMap((i) => i.image ?? []));
  const [rows, versions, notes, originals, preferences, filing, households, meals] = await Promise.all([
    repo.listRecipesForExport(db, userId),
    repo.listVersionsForExport(db, userId),
    repo.listOwnNotesForExport(db, userId),
    repo.listOriginalsForExport(db, userId, pantryPhotos),
    repo.findPreferences(db, userId),
    repo.listFilingForExport(db, userId),
    repo.listHouseholdsForExport(db, userId),
    repo.listMealEntriesForExport(db, userId),
  ]);

  // Photo files: only the originals that the user's own recipes and pantry name, and that storage still has.
  const own = new Map(originals.map((o) => [o.id, o]));
  const named = new Set([...rows.flatMap((r) => mediaIdsOf(documentOf(r))), ...pantryPhotos]);
  const media: {
    id: string;
    identifier: string;
    file: string;
    bytes: number;
    sha256: string;
    width: number;
    height: number;
  }[] = [];
  for (const id of named) {
    const o = own.get(id);
    const data = o && (await storage.get(o.storageKey));
    if (o && data) {
      media.push({
        id,
        identifier: o.identifier ?? id,
        file: fileOf(id),
        bytes: data.length,
        sha256: sha256Hex(data),
        width: o.width,
        height: o.height,
      });
    }
  }
  const inBundle = new Set(media.map((m) => m.id));

  const recipes = [];
  for (const row of rows) {
    const document: RecipeDocument = documentOf(row);
    const ids = mediaIdsOf(document).filter((id) => inBundle.has(id));
    let isBasedOn: { id: string; name: string; author: string; version: number | null } | null = null;
    if (row.parentRecipeId) {
      const parent = await repo.findRecipe(db, row.parentRecipeId);
      if (parent && canLinkOriginal(parent, userId, await grantedFor(db, parent, userId))) {
        isBasedOn = {
          id: parent.id,
          name: parent.name,
          author: (await repo.findUserName(db, parent.ownerUserId)) ?? '',
          version: row.adaptedFromVersionId
            ? ((await repo.findVersionNumber(db, row.adaptedFromVersionId)) ?? null)
            : null,
        };
      }
    }
    const cover = [document.image, ...document.gallery].filter((id): id is string => id !== null && inBundle.has(id));
    recipes.push({
      id: row.id,
      identifier: row.identifier ?? row.id,
      document,
      jsonLd: toSchemaOrgRecipe({
        document,
        imageUrls: cover.map(fileOf),
        author: owner,
        // The original recipe when it may be named, else the page it was imported from.
        isBasedOn: isBasedOn ? `${appUrl.replace(/\/$/, '')}/recipes/${isBasedOn.id}` : row.isBasedOnUrl,
        dateCreated: row.dateCreated,
        dateModified: row.dateModified,
        datePublished: row.datePublished,
      }),
      visibility: row.visibility,
      version: row.version,
      dateCreated: row.dateCreated.toISOString(),
      dateModified: row.dateModified.toISOString(),
      datePublished: row.datePublished?.toISOString() ?? null,
      isBasedOn,
      isBasedOnUrl: row.isBasedOnUrl,
      unverifiedFields: row.unverifiedFields,
      versions: versions
        .filter((v) => v.recipeId === row.id)
        .map((v) => ({
          version: v.version,
          dateCreated: v.dateCreated.toISOString(),
          changedFields: v.changedFields,
          document: withPhotoFields(v.snapshot.document),
        })),
      category: filing.category.get(row.id) ?? null,
      tags: filing.tags.get(row.id) ?? [],
      collections: filing.collections.get(row.id) ?? [],
      cookingNote: notes.find((n) => n.recipeId === row.id)?.text ?? null,
      media: ids,
    });
  }

  const recipesBytes = enc.encode(JSON.stringify(recipes, null, 2));
  // schema.org ItemList, names only: no ids.
  const listsBytes = enc.encode(
    JSON.stringify(
      lists.map((l) => ({
        name: l.name,
        kind: l.kind,
        dateCreated: l.dateCreated.toISOString(),
        itemListElement: l.items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unitText: i.unitText,
          checked: i.checked,
          ...(l.kind === 'pantry' && {
            expires: i.expires,
            location: i.location,
            description: i.description,
            image: i.image && inBundle.has(i.image) ? i.image : null,
          }),
        })),
      })),
      null,
      2,
    ),
  );
  // Your own plan only: a household's belongs to the household. A meal moved from there may hold another
  // cook's recipe, whose id goes out only if the app would link it.
  const linked = await linkedRecipes(db, userId, meals);
  const mealsBytes = enc.encode(
    JSON.stringify(
      meals.map((m) => ({
        id: m.id,
        identifier: m.identifier ?? m.id,
        startDate: m.startDate,
        startTime: m.startTime.slice(0, 5),
        mealSlot: m.mealSlot,
        name: m.name,
        recipeId: linked(m)?.id ?? null,
        recipeYield: m.recipeYield,
        description: m.description,
        dateCreated: m.dateCreated.toISOString(),
        dateModified: m.dateModified.toISOString(),
      })),
      null,
      2,
    ),
  );
  const manifest = enc.encode(
    JSON.stringify(
      {
        format: EXPORT_FORMAT,
        formatVersion: EXPORT_FORMAT_VERSION,
        createdAt: now.toISOString(),
        generator: `tanoor ${version}`,
        owner: { name: owner, bio: profile?.bio ?? '' },
        recipes: recipes.length,
        preferences,
        households: households.map((h) => ({ ...h, dateJoined: h.dateJoined.toISOString() })),
        media,
      },
      null,
      2,
    ),
  );

  async function* files(): AsyncGenerator<TarFile> {
    yield { name: 'manifest.json', size: manifest.length, body: manifest };
    yield { name: 'recipes.json', size: recipesBytes.length, body: recipesBytes };
    yield { name: 'shopping-lists.json', size: listsBytes.length, body: listsBytes };
    yield { name: 'meal-plan.json', size: mealsBytes.length, body: mealsBytes };
    for (const m of media) {
      const data = await storage.get(own.get(m.id)?.storageKey ?? '');
      if (!data || sha256Hex(data) !== m.sha256) throw new Error(`photo ${m.id} changed during the export`);
      yield { name: m.file, size: data.length, body: data };
    }
  }
  const body = gzipStream(tarChunks(files()));
  body.on('error', (err) => log.error('export stream failed', { userId, error: err.message }));
  log.info('export created', { userId, recipes: recipes.length, photos: media.length });
  return { filename: `tanoor-export-${now.toISOString().slice(0, 10)}.tar.gz`, body };
}
