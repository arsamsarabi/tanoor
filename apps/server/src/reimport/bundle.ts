// Reads a `tanoor-export` archive (docs/product/export-format.md) that a user uploaded, so it is treated
// as hostile: the whole archive is checked (format, version, listed files, sizes, checksums) before the
// caller writes anything. Unknown fields are ignored, as the format's version policy asks.
import { createReadStream } from 'node:fs';
import { collect, digest, gunzip, openArchive } from '@tanoor/core/archive';
import { ValidationError } from '@tanoor/core/errors';
import { z } from 'zod';
import { EXPORT_FORMAT, EXPORT_FORMAT_VERSION } from '@/export';

export const BUNDLE_LIMITS = {
  expandedBytes: 2 * 1024 ** 3,
  recipesBytes: 64 * 1024 ** 2,
  listsBytes: 16 * 1024 ** 2,
  mealsBytes: 32 * 1024 ** 2,
  photoBytes: 20 * 1024 ** 2,
  photos: 10_000,
  /** Root .json files a later version may add; they are skipped. */
  otherFiles: 16,
  recipes: 5000,
  lists: 200,
  meals: 10_000,
} as const;

const Manifest = z.object({
  media: z
    .array(
      z.object({
        id: z.uuid(),
        identifier: z.uuid().optional(),
        file: z.string(),
        bytes: z.int().min(0).max(BUNDLE_LIMITS.photoBytes),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
      }),
    )
    .max(BUNDLE_LIMITS.photos),
});

export interface Bundle {
  /** Still unchecked: the caller validates each one. */
  recipes: unknown[];
  lists: unknown[];
  meals: unknown[];
  /** Media id in the file → the photo's identifier. */
  photos: Map<string, string>;
}

const archiveOf = (path: string): ReturnType<typeof openArchive> =>
  openArchive(gunzip(createReadStream(path)), { maxBytes: BUNDLE_LIMITS.expandedBytes });

async function list(body: AsyncIterable<Uint8Array>, name: string, bytes: number, max: number): Promise<unknown[]> {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(await collect(body, bytes)));
  } catch (e) {
    if (e instanceof SyntaxError) throw new ValidationError(`${name} is not valid JSON.`);
    throw e;
  }
  if (!Array.isArray(value) || value.length > max) throw new ValidationError(`${name} is not a list of up to ${max}.`);
  return value;
}

/** Reads the archive once and throws on the first thing wrong with it. Changes nothing. */
export async function readBundle(path: string): Promise<Bundle> {
  const { manifest: raw, entries } = await archiveOf(path);
  const head = z.object({ format: z.unknown(), formatVersion: z.unknown() }).safeParse(raw);
  if (!head.success || head.data.format !== EXPORT_FORMAT) {
    throw new ValidationError('This is not a Tanoor export. An instance backup is restored by the admin instead.');
  }
  if (head.data.formatVersion !== EXPORT_FORMAT_VERSION) {
    throw new ValidationError(
      `This export uses format version ${String(head.data.formatVersion)}; this Tanoor reads version ${EXPORT_FORMAT_VERSION}.`,
    );
  }
  const manifest = Manifest.safeParse(raw);
  if (!manifest.success) throw new ValidationError('The export manifest is invalid.');

  const files = new Map(manifest.data.media.map((m) => [`media/${m.id}.webp`, m]));
  if (files.size !== manifest.data.media.length || manifest.data.media.some((m) => m.file !== `media/${m.id}.webp`)) {
    throw new ValidationError('The export manifest lists its photos wrongly.');
  }
  let recipes: unknown[] | undefined;
  let lists: unknown[] = [];
  let meals: unknown[] = [];
  let seen = 0;
  let others = 0;
  for await (const entry of entries) {
    const photo = files.get(entry.name);
    if (photo) {
      // The declared size is checked before any byte is hashed.
      if (entry.size !== photo.bytes) throw new ValidationError(`${entry.name} does not match its declared size.`);
      if ((await digest(entry.body)).sha256 !== photo.sha256) {
        throw new ValidationError(`${entry.name} does not match its checksum.`);
      }
      seen++;
    } else if (entry.name === 'recipes.json') {
      recipes = await list(entry.body, entry.name, BUNDLE_LIMITS.recipesBytes, BUNDLE_LIMITS.recipes);
    } else if (entry.name === 'shopping-lists.json') {
      lists = await list(entry.body, entry.name, BUNDLE_LIMITS.listsBytes, BUNDLE_LIMITS.lists);
    } else if (entry.name === 'meal-plan.json') {
      meals = await list(entry.body, entry.name, BUNDLE_LIMITS.mealsBytes, BUNDLE_LIMITS.meals);
    } else if (entry.name.includes('/') || !entry.name.endsWith('.json') || ++others > BUNDLE_LIMITS.otherFiles) {
      throw new ValidationError(`The export holds an unlisted file: ${entry.name}.`);
    }
  }
  if (!recipes) throw new ValidationError('The export has no recipes.json.');
  if (seen !== files.size) throw new ValidationError('The export is missing a photo it lists.');
  return { recipes, lists, meals, photos: new Map(manifest.data.media.map((m) => [m.id, m.identifier ?? m.id])) };
}

/** The photo files named in `wanted`, one at a time. Call after readBundle. */
export async function* readPhotos(
  path: string,
  wanted: ReadonlySet<string>,
): AsyncGenerator<{ id: string; bytes: Uint8Array }> {
  if (wanted.size === 0) return;
  const { entries } = await archiveOf(path);
  for await (const entry of entries) {
    const id = /^media\/(.+)\.webp$/.exec(entry.name)?.[1];
    if (id && wanted.has(id)) yield { id, bytes: await collect(entry.body, BUNDLE_LIMITS.photoBytes) };
  }
}
