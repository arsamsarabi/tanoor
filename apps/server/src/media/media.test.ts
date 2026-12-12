import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { storageKey } from '@tanoor/core/media';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { PIPELINE_VERSION, UNSUPPORTED } from '@tanoor/media';
import sharp from 'sharp';
import { jpegPhoto, type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { TOO_BIG } from './routes';

interface Asset {
  id: string;
  state: string;
  width: number;
  height: number;
  failure: string | null;
}

describe.skipIf(!testDatabaseUrl)('media API', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
  });
  afterAll(() => t.drop());

  /** A recipe of Ann's whose cover is `photo`, attached and shared as `visibility`. */
  async function recipeWithCover(photo: string, visibility: string): Promise<string> {
    const { id } = (await (await api.call('POST', '/recipes', ann, recipeBody())).json()) as { id: string };
    await t.pool.query('update media_assets set recipe_id = $2 where id = $1', [photo, id]);
    await t.pool.query('update recipes set image = $2, visibility = $3 where id = $1', [id, photo, visibility]);
    return id;
  }
  const read = (id: string, cookie = '', kind = 'display'): Promise<Response> =>
    api.call('GET', `/media/${id}/${kind}`, cookie);

  test('an upload is pending, stored without its EXIF, and queued for variants', async () => {
    const res = await api.upload(ann, await jpegPhoto(120, 90));
    expect(res.status).toBe(201);
    const asset = (await res.json()) as Asset;
    expect(asset).toMatchObject({ state: 'pending', width: 120, height: 90, failure: null });
    expect(api.enqueued).toContain(asset.id);
    const stored = await api.storage.get(storageKey(asset.id, 'original', PIPELINE_VERSION));
    const meta = await sharp(stored ?? new Uint8Array()).metadata();
    expect([meta.format, meta.exif]).toEqual(['webp', undefined]);
  });

  test('signed out, an upload gets 401', async () => {
    expect((await api.upload('', await jpegPhoto())).status).toBe(401);
  });

  test('over 10 MB gets 413 with a message', async () => {
    const res = await api.upload(ann, new Uint8Array(10 * 1024 * 1024 + 1));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: TOO_BIG });
  });

  test('a file that is not a photo gets 400, whatever its name and type', async () => {
    const res = await api.upload(ann, new TextEncoder().encode('not a photo'), 'x.jpg', 'image/jpeg');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: UNSUPPORTED });
  });

  test('when the job cannot be queued, nothing of the upload is kept', async () => {
    const before = (await t.pool.query('select count(*)::int as n from media_assets')).rows[0].n;
    api.failNextEnqueue();
    expect((await api.upload(ann, await jpegPhoto())).status).toBe(500);
    expect((await t.pool.query('select count(*)::int as n from media_assets')).rows[0].n).toBe(before);
  });

  test('the uploader polls the state; anyone else gets 404', async () => {
    const { id } = (await (await api.upload(ann, await jpegPhoto())).json()) as Asset;
    expect(((await (await api.call('GET', `/media/${id}`, ann)).json()) as Asset).state).toBe('pending');
    expect((await api.call('GET', `/media/${id}`, bob)).status).toBe(404);
    expect((await api.call('GET', `/media/${id}`)).status).toBe(401);
  });

  test('a photo is readable by its owner; others only while its recipe is shared', async () => {
    const photo = await api.readyPhoto(ann);
    const own = await read(photo, ann);
    expect(own.status).toBe(200);
    expect(own.headers.get('content-type')).toBe('image/webp');
    expect(own.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect((await sharp(new Uint8Array(await own.arrayBuffer())).metadata()).width).toBe(120);
    expect((await read(photo, bob)).status).toBe(404);

    const recipe = await recipeWithCover(photo, 'private');
    expect((await read(photo, bob)).status).toBe(404);
    expect((await read(photo)).status).toBe(404);

    await t.pool.query("update recipes set visibility = 'unlisted' where id = $1", [recipe]);
    const unlisted = await read(photo);
    expect(unlisted.status).toBe(200);
    expect(unlisted.headers.get('cache-control')).toStartWith('private');

    await t.pool.query("update recipes set visibility = 'public' where id = $1", [recipe]);
    const shared = await read(photo, '', 'thumb');
    expect(shared.status).toBe(200);
    expect(shared.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  test('a photo no longer in the recipe is hidden from others but stays the owner’s', async () => {
    const [old, current] = [await api.readyPhoto(ann), await api.readyPhoto(ann)];
    const recipe = await recipeWithCover(old, 'public');
    await t.pool.query('update media_assets set recipe_id = $2 where id = $1', [current, recipe]);
    await t.pool.query('update recipes set image = $2 where id = $1', [recipe, current]);
    expect((await read(old)).status).toBe(404);
    expect((await read(old, ann)).status).toBe(200);
    expect((await read(current)).status).toBe(200);
  });

  test('a photo that is not ready yet, or a bad id or size, gets 404 or 400', async () => {
    const { id } = (await (await api.upload(ann, await jpegPhoto())).json()) as Asset;
    expect((await read(id, ann)).status).toBe(404);
    expect((await read('not-a-uuid', ann)).status).toBe(400);
    expect((await read(id, ann, 'original')).status).toBe(400);
  });
});
