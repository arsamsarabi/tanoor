// Collects what a cookbook PDF holds and hands it to the layout. Only recipes the caller may read go in:
// an id that is missing or unreadable is dropped without a trace (same as a missing one), so the PDF
// cannot be used to probe for private recipes. Photos load through readVariant, the media route's own check.
import { NotFoundError, ValidationError } from '@tanoor/core/errors';
import { log } from '@tanoor/core/log';
import type { SearchScope } from '@tanoor/core/recipes';
import { type Db, repo } from '@tanoor/db';
import { type MediaStorage, toJpeg } from '@tanoor/media';
import { readVariant } from '@/media/media-service';
import { getCollection } from '@/organisation/service';
import { documentOf, mayRead } from '@/recipes';
import { type CookbookOptions, type CookbookRecipe, renderCookbook } from './layout';

/** Most recipes in one cookbook. */
export const MAX_RECIPES = 100;
/** Photos stop being added once the embedded JPEGs reach this many bytes (the PDF stays around 30 MB at most). */
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
/** Photos stop being added after this long, so a slow disk cannot hold the request open. */
export const PHOTO_BUDGET_MS = 20_000;

export const TOO_MANY_RECIPES = `A cookbook holds up to ${MAX_RECIPES} recipes. Pick fewer, or a smaller collection.`;
export const NOTHING_TO_EXPORT = 'None of those recipes could be found.';

export type CookbookSource =
  | { kind: 'recipes'; ids: readonly string[] }
  | { kind: 'collection'; collectionId: string }
  | { kind: 'library' };

export interface CookbookDeps {
  db: Db;
  storage: MediaStorage;
}

export interface CookbookRequest {
  source: CookbookSource;
  title: string;
  photos: boolean;
  notes: boolean;
  pageSize: CookbookOptions['pageSize'];
}

async function idsOf(db: Db, userId: string, source: CookbookSource): Promise<string[]> {
  if (source.kind === 'recipes') return [...new Set(source.ids)];
  let scope: SearchScope = { kind: 'library', userId };
  if (source.kind === 'collection') {
    await getCollection(db, userId, source.collectionId); // 404 unless the user's or shared with them
    scope = { kind: 'collection', userId, collectionId: source.collectionId };
  }
  const filters = { terms: [], ingredients: [], diet: [], allergenFree: [] };
  const found = await repo.searchRecipes(db)(scope, filters, { limit: MAX_RECIPES + 1, offset: 0, sort: 'newest' });
  return found.rows.map((r) => r.id);
}

export async function createCookbook(
  { db, storage }: CookbookDeps,
  userId: string,
  req: CookbookRequest,
  now: Date = new Date(),
): Promise<{ filename: string; pdf: Uint8Array; recipes: number }> {
  const ids = await idsOf(db, userId, req.source);
  if (ids.length > MAX_RECIPES) throw new ValidationError(TOO_MANY_RECIPES);

  const names = new Map<string, string>();
  const loaded: { id: string; recipe: Omit<CookbookRecipe, 'photo'>; photoId: string | null }[] = [];
  for (const id of ids) {
    const row = await repo.findRecipe(db, id);
    if (!row || !(await mayRead(db, row, userId))) continue;
    const document = documentOf(row);
    if (!names.has(row.ownerUserId)) names.set(row.ownerUserId, (await repo.findUserName(db, row.ownerUserId)) ?? '');
    loaded.push({
      id,
      photoId: document.image ?? document.gallery[0] ?? null,
      recipe: {
        document,
        author: names.get(row.ownerUserId) ?? '',
        isBasedOnUrl: row.isBasedOnUrl,
        cookingNote: req.notes ? (await repo.findCookingNote(db, userId, id)).text || null : null,
      },
    });
  }
  if (loaded.length === 0) throw new NotFoundError(NOTHING_TO_EXPORT);
  // Collections and the library read alphabetically; a hand-picked list keeps the order it was picked in.
  if (req.source.kind !== 'recipes')
    loaded.sort((a, b) => a.recipe.document.name.localeCompare(b.recipe.document.name));

  const deadline = Date.now() + PHOTO_BUDGET_MS;
  let photoBytes = 0;
  const recipes: CookbookRecipe[] = [];
  for (const l of loaded) {
    let photo: Uint8Array | null = null;
    if (req.photos && l.photoId && photoBytes < MAX_PHOTO_BYTES && Date.now() < deadline) {
      try {
        // A photo that is gone, still processing or in a format sharp cannot read is skipped, not fatal.
        photo = await toJpeg((await readVariant(db, storage, l.photoId, 'display', userId)).bytes);
        photoBytes += photo.length;
      } catch (err) {
        if (!(err instanceof NotFoundError))
          log.warn('cookbook photo skipped', { userId, recipeId: l.id, error: String(err) });
      }
    }
    recipes.push({ ...l.recipe, photo });
  }

  const compiledBy = names.get(userId) ?? (await repo.findUserName(db, userId)) ?? '';
  const pdf = await renderCookbook(recipes, {
    title: req.title,
    compiledBy,
    date: now,
    pageSize: req.pageSize,
    notes: req.notes,
  });
  log.info('cookbook created', { userId, recipes: recipes.length, bytes: pdf.length });
  return { filename: `tanoor-cookbook-${now.toISOString().slice(0, 10)}.pdf`, pdf, recipes: recipes.length };
}
