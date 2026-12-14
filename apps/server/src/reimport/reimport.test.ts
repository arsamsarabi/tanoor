import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { z } from '@hono/zod-openapi';
import { collect, gunzip, readTar, sha256Hex, type TarFile, tarChunks } from '@tanoor/core/archive';
import { ValidationError } from '@tanoor/core/errors';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { createImporter } from './import-service';
import { IMPORTS_PER_MINUTE } from './routes';
import type { ImportResult } from './schemas';

type Result = z.infer<typeof ImportResult>;
type Parts = [string, Uint8Array][];

const enc = new TextEncoder();
const json = (v: unknown): Uint8Array => enc.encode(JSON.stringify(v));
const parse = <T>(b: Uint8Array | undefined): T => JSON.parse(new TextDecoder().decode(b)) as T;

async function unpack(bytes: Uint8Array): Promise<Parts> {
  async function* once(): AsyncGenerator<Uint8Array> {
    yield bytes;
  }
  const parts: Parts = [];
  for await (const e of readTar(gunzip(once()))) parts.push([e.name, await collect(e.body, 1 << 30)]);
  return parts;
}

async function pack(parts: Parts): Promise<Uint8Array> {
  const files: TarFile[] = parts.map(([name, body]) => ({ name, size: body.length, body }));
  return Bun.gzipSync(new Uint8Array(await collect(tarChunks(files), 1 << 30)));
}

const replace = (parts: Parts, name: string, body: Uint8Array): Parts =>
  parts.map(([n, b]) => [n, n === name ? body : b]);

interface Exported {
  id: string;
  identifier: string;
  document: { name: string; description: string | null };
}
const editRecipes = (parts: Parts, change: (all: Exported[]) => void): Parts => {
  const all = parse<Exported[]>(parts.find(([n]) => n === 'recipes.json')?.[1]);
  change(all);
  return replace(parts, 'recipes.json', json(all));
};

describe.skipIf(!testDatabaseUrl)('re-import of an export', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let cat = '';
  let file: Uint8Array;
  let soupId = '';

  const post = (cookie: string, body: Uint8Array, query = '', type = 'application/gzip'): Promise<Response> =>
    Promise.resolve(
      api.app.request(`/api/me/import${query}`, {
        method: 'POST',
        headers: { 'content-type': type, origin: 'http://localhost:3000', cookie },
        body: new Uint8Array(body) as Uint8Array<ArrayBuffer>,
      }),
    );
  // Past the per-minute limit, which has its own test: the route's importer without it.
  const run = async (cookie: string, body: Uint8Array, updateChanged = false): Promise<Result> => {
    const importer = createImporter({
      db: t.db,
      media: { storage: api.storage, enqueueVariants: async () => {} },
    });
    const stream = new Response(body as Uint8Array<ArrayBuffer>).body;
    return importer.run(stream, body.length, await userId(cookie), updateChanged);
  };
  const userId = async (cookie: string): Promise<string> =>
    ((await (await api.call('GET', '/auth/get-session', cookie)).json()) as { user: { id: string } }).user.id;
  const download = async (cookie: string): Promise<Uint8Array> =>
    new Uint8Array(await (await api.call('GET', '/me/export', cookie)).arrayBuffer());
  const count = async (table: string, ownerColumn: string, cookie: string): Promise<number> => {
    const { rows } = await t.pool.query(`select count(*)::int as n from ${table} where ${ownerColumn} = $1`, [
      await userId(cookie),
    ]);
    return rows[0].n;
  };
  const create = async (cookie: string, body: Record<string, unknown>): Promise<string> =>
    ((await (await api.call('POST', '/recipes', cookie, body)).json()) as { id: string }).id;

  const lists = async (cookie: string): Promise<{ name: string; kind: string; items: string[] }[]> => {
    const all = (await (await api.call('GET', '/shopping-lists', cookie)).json()) as { id: string }[];
    return Promise.all(
      all.map(async ({ id }) => {
        const list = (await (await api.call('GET', `/shopping-lists/${id}`, cookie)).json()) as {
          name: string;
          kind: string;
          itemListElement: { name: string }[];
        };
        return { name: list.name, kind: list.kind, items: list.itemListElement.map((i) => i.name) };
      }),
    );
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    cat = await api.signUp('Cat');
    const cover = await api.readyPhoto(ann);
    soupId = await create(ann, recipeBody({ name: 'Soup', image: cover }));
    await api.call('PUT', `/recipes/${soupId}`, ann, {
      ...recipeBody({ name: 'Soup', description: 'Better', image: cover }),
      version: 1,
    });
    await api.call('PUT', `/recipes/${soupId}/visibility`, ann, { visibility: 'public' });
    await api.call('PUT', `/recipes/${soupId}/cooking-note`, ann, { text: 'Less salt' });
    const tag = (await (await api.call('POST', '/tags', ann, { name: 'weeknight' })).json()) as { id: string };
    await api.call('PUT', `/recipes/${soupId}/labels`, ann, { categoryId: null, tagIds: [tag.id] });
    const list = (await (await api.call('POST', '/shopping-lists', ann, { name: 'Saturday' })).json()) as {
      id: string;
    };
    for (const name of ['potatoes', 'leeks']) await api.call('POST', `/shopping-lists/${list.id}/items`, ann, { name });
    const { id: pantry } = (await (await api.call('PUT', '/pantry', ann)).json()) as { id: string };
    await api.call('POST', `/shopping-lists/${pantry}/items`, ann, {
      name: 'rice',
      quantity: { value: 2 },
      unitText: 'kg',
      expires: '2027-03-01',
      location: 'Shed',
      description: 'basmati',
      image: await api.readyPhoto(ann),
    });
    file = await download(ann);
  });
  afterAll(() => t.drop());

  test('into the account it came from, everything is already there', async () => {
    const before = await count('recipes', 'owner_user_id', ann);
    const result = await run(ann, file);
    expect(result.recipes.skipped.map((s) => s.reason)).toEqual(['identical']);
    expect(result.recipes.added).toEqual([]);
    expect(result.shoppingLists.skipped).toEqual([
      { name: 'Saturday', reason: 'exists' },
      { name: 'Pantry', reason: 'exists' },
    ]);
    expect(await count('recipes', 'owner_user_id', ann)).toBe(before);
  });

  test('into another account: a Private copy with photo, history, filing and lists, and no twin later', async () => {
    const first = await run(cat, file);
    expect(first.recipes.added.map((r) => r.name)).toEqual(['Soup']);
    expect(first.shoppingLists.added).toEqual(['Saturday', 'Pantry']);
    expect(first).toMatchObject({ photosLeftOut: 0, versionsLeftOut: 0, labelsLeftOut: 0 });
    const id = first.recipes.added[0]?.id ?? '';
    expect(id).not.toBe(soupId);
    const recipe = (await (await api.call('GET', `/recipes/${id}`, cat)).json()) as Record<string, unknown>;
    expect(recipe).toMatchObject({ visibility: 'private', version: 2, description: 'Better' });
    expect(recipe.image).toBeString();
    const note = (await (await api.call('GET', `/recipes/${id}/cooking-note`, cat)).json()) as { text: string };
    expect(note.text).toBe('Less salt');
    expect(await lists(cat)).toEqual([
      { name: 'Pantry', kind: 'pantry', items: ['rice'] },
      { name: 'Saturday', kind: 'list', items: ['potatoes', 'leeks'] },
    ]);
    const { rows: rice } = await t.pool.query(
      `select i.expires::text, i.location, i.description, i.unit_text, a.owner_user_id = $1 as mine
         from shopping_list_items i join shopping_lists l on l.id = i.list_id join media_assets a on a.id = i.image
        where l.owner_user_id = $1 and i.name = 'rice'`,
      [await userId(cat)],
    );
    expect(rice).toEqual([
      { expires: '2027-03-01', location: 'Shed', description: 'basmati', unit_text: 'kg', mine: true },
    ]);

    const assets = await count('media_assets', 'owner_user_id', cat);
    const again = await run(cat, file, true);
    expect(again.recipes.skipped).toEqual([{ id, name: 'Soup', reason: 'identical' }]);
    expect(again.recipes.added.concat(again.recipes.updated)).toEqual([]);
    expect(await count('recipes', 'owner_user_id', cat)).toBe(1);
    expect(await count('media_assets', 'owner_user_id', cat)).toBe(assets);
    // Exported from here and brought home: still the same recipe.
    const home = await run(ann, await download(cat), true);
    expect(home.recipes.skipped.map((s) => [s.id, s.reason])).toEqual([[soupId, 'identical']]);
  });

  test('a changed recipe is skipped, or with the option becomes a new version', async () => {
    const changed = await pack(
      editRecipes(await unpack(file), (all) => {
        if (all[0]) all[0].document.description = 'From the file';
      }),
    );
    const skipped = await run(ann, changed);
    expect(skipped.recipes.skipped).toEqual([{ id: soupId, name: 'Soup', reason: 'changed' }]);
    const assets = await count('media_assets', 'owner_user_id', ann);
    const updated = await run(ann, changed, true);
    expect(updated.recipes.updated).toEqual([{ id: soupId, name: 'Soup' }]);
    const recipe = (await (await api.call('GET', `/recipes/${soupId}`, ann)).json()) as Record<string, unknown>;
    expect(recipe).toMatchObject({ version: 3, description: 'From the file', visibility: 'public' });
    // The photo it already had is reused.
    expect(await count('media_assets', 'owner_user_id', ann)).toBe(assets);
    expect((await run(ann, changed, true)).recipes.updated).toEqual([]);
  });

  test('a pantry comes back as the pantry, only into an empty one, a bare name once', async () => {
    const hal = await api.signUp('Hal');
    const ensure = async (): Promise<string> =>
      ((await (await api.call('PUT', '/pantry', hal)).json()) as { id: string }).id;
    const entry = (kind: string, ...items: string[]): object => ({
      name: 'Pantry',
      kind,
      itemListElement: items.map((name) => ({ name, checked: true })),
    });
    const bundle = async (...entries: object[]): Promise<Uint8Array> =>
      pack(replace(await unpack(file), 'shopping-lists.json', json(entries)));
    await ensure();
    // An ordinary list may be called Pantry too.
    const result = await run(hal, await bundle(entry('pantry', 'Potatoes', 'potato'), entry('list', 'flour')));
    expect(result.shoppingLists).toEqual({ added: ['Pantry', 'Pantry'], skipped: [] });
    expect((await lists(hal)).map((l) => [l.kind, l.items]).sort()).toEqual([
      ['list', ['flour']],
      ['pantry', ['Potatoes']],
    ]);
    const { rows } = await t.pool.query(
      'select quantity, unit_text, checked from shopping_list_items where list_id = $1',
      [await ensure()],
    );
    expect(rows).toEqual([{ quantity: null, unit_text: null, checked: false }]);
    // Amounts are kept, so two of one name with amounts are two things.
    const ivy = await api.signUp('Ivy');
    const amounts = ['potatoes', 'potato'].map((name) => ({ name, quantity: { value: 2 }, checked: false }));
    await run(ivy, await bundle({ name: 'Pantry', kind: 'pantry', itemListElement: amounts }));
    expect((await lists(ivy))[0]?.items).toEqual(['potatoes', 'potato']);
    // What has been used up since is not put back into a pantry that still holds something.
    const again = await run(hal, await bundle(entry('pantry', 'eggs')));
    expect(again.shoppingLists).toEqual({ added: [], skipped: [{ name: 'Pantry', reason: 'exists' }] });
  });

  test("someone else's recipe with the same id is left alone", async () => {
    const dan = await api.signUp('Dan');
    const theirs = await pack(
      editRecipes(await unpack(file), (all) => {
        if (all[0]) all[0].document.name = 'Overwritten';
      }),
    );
    const before = await t.pool.query('select * from recipes where id = $1', [soupId]);
    const result = await run(dan, theirs, true);
    expect(result.recipes.added.map((r) => r.id)).not.toContain(soupId);
    expect(result.recipes.updated).toEqual([]);
    expect((await t.pool.query('select * from recipes where id = $1', [soupId])).rows).toEqual(before.rows);
  });

  test('a recipe that breaks the rules of a save is listed, not imported', async () => {
    const eve = await api.signUp('Eve');
    const bad = await pack(
      editRecipes(await unpack(file), (all) => {
        if (all[0]) all[0].document.name = '';
      }),
    );
    const result = await run(eve, bad);
    expect(result.recipes.skipped.map((s) => s.reason)).toEqual(['unreadable']);
    expect(await count('recipes', 'owner_user_id', eve)).toBe(0);
  });

  test('a hostile or damaged archive is refused and changes nothing', async () => {
    const fay = await api.signUp('Fay');
    const parts = await unpack(file);
    const photo = parts.find(([n]) => n.startsWith('media/'))?.[0] ?? '';
    const manifest = parse<Record<string, unknown>>(parts[0]?.[1]);
    const wrong = new Uint8Array(parts.find(([n]) => n === photo)?.[1] ?? []);
    wrong[wrong.length - 1] = (wrong.at(-1) ?? 0) ^ 1;
    const cases: [string, Uint8Array][] = [
      ['checksum', await pack(replace(parts, photo, wrong))],
      ['unlisted', await pack([...parts, ['media/extra.webp', enc.encode('x')]])],
      ['missing a photo', await pack(parts.filter(([n]) => n !== photo))],
      ['format version', await pack(replace(parts, 'manifest.json', json({ ...manifest, formatVersion: 2 })))],
      ['not an export', await pack(replace(parts, 'manifest.json', json({ format: 'tanoor-backup' })))],
      ['no recipes', await pack(parts.filter(([n]) => n !== 'recipes.json'))],
      ['not gzip', enc.encode('hello')],
    ];
    for (const [what, body] of cases) {
      await expect(run(fay, body), what).rejects.toThrow(ValidationError);
    }
    expect(await count('recipes', 'owner_user_id', fay)).toBe(0);
    expect(await count('media_assets', 'owner_user_id', fay)).toBe(0);
    expect(sha256Hex(wrong)).not.toBe(sha256Hex(parts.find(([n]) => n === photo)?.[1] ?? new Uint8Array()));
  });

  test('the route takes only signed-in gzip, caps the size and is rate limited', async () => {
    expect((await post('', file)).status).toBe(401);
    const gus = await api.signUp('Gus');
    expect((await post(gus, file, '', 'text/plain')).status).toBe(400);
    const small = createImporter({ db: t.db, media: { storage: api.storage, enqueueVariants: async () => {} } }, 100);
    await expect(small.run(new Response(file as Uint8Array<ArrayBuffer>).body, null, 'u', false)).rejects.toThrow(
      /over/,
    );
    for (let i = 0; i < IMPORTS_PER_MINUTE; i++) expect((await post(gus, file)).status).toBe(200);
    expect((await post(gus, file)).status).toBe(429);
  });
});
