import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { collect, gunzip, readTar, sha256Hex } from '@tanoor/core/archive';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { EXPORTS_PER_MINUTE } from './routes';

type Parts = Map<string, Uint8Array>;
const text = (b: Uint8Array | undefined): string => new TextDecoder().decode(b);

async function read(res: Response): Promise<Parts> {
  const parts: Parts = new Map();
  const bytes = new Uint8Array(await res.arrayBuffer());
  async function* once(): AsyncGenerator<Uint8Array> {
    yield bytes;
  }
  for await (const e of readTar(gunzip(once()))) parts.set(e.name, await collect(e.body, 1 << 30));
  return parts;
}

interface Exported {
  id: string;
  document: { name: string; image: string | null; gallery: string[] };
  jsonLd: Record<string, unknown>;
  visibility: string;
  isBasedOn: { id: string; name: string; author: string; version: number | null } | null;
  versions: { version: number; document: { name: string } }[];
  cookingNote: string | null;
  category: string | null;
  tags: string[];
  collections: string[];
  media: string[];
}

describe.skipIf(!testDatabaseUrl)('per-user export', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let annId = '';
  let bobId = '';
  let parts: Parts;
  let bobPhoto = '';
  let bobPhoto2 = '';
  let annPhotos: string[] = [];
  const ids = { pub: '', priv: '', bobPub: '', bobPriv: '', bobLater: '', adaptPub: '', adaptLost: '' };

  const create = async (cookie: string, body: Record<string, unknown>): Promise<string> =>
    ((await (await api.call('POST', '/recipes', cookie, body)).json()) as { id: string }).id;
  const attachedPhoto = async (cookie: string): Promise<string> => {
    const id = await api.readyPhoto(cookie);
    return id;
  };
  const userId = async (cookie: string): Promise<string> =>
    ((await (await api.call('GET', '/auth/get-session', cookie)).json()) as { user: { id: string } }).user.id;

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    annId = await userId(ann);
    bobId = await userId(bob);
    annPhotos = [await attachedPhoto(ann), await attachedPhoto(ann)];
    bobPhoto = await attachedPhoto(bob);
    bobPhoto2 = await attachedPhoto(bob);
    // Ann: a public recipe with cover and gallery, a private one, an unlisted one.
    ids.pub = await create(ann, recipeBody({ name: 'Ann public', image: annPhotos[0], gallery: [annPhotos[1]] }));
    await api.call('PUT', `/recipes/${ids.pub}/visibility`, ann, { visibility: 'public' });
    await api.call('PUT', `/recipes/${ids.pub}`, ann, {
      ...recipeBody({ name: 'Ann public v2', image: annPhotos[0], gallery: [annPhotos[1]] }),
      version: 1,
    });
    ids.priv = await create(ann, recipeBody({ name: 'Ann private' }));
    await api.call('PUT', `/recipes/${ids.pub}/cooking-note`, ann, { text: 'Ann note' });
    const named = async (path: string, cookie: string, name: string): Promise<string> =>
      ((await (await api.call('POST', path, cookie, { name })).json()) as { id: string }).id;
    const category = await named('/categories', ann, 'Soups');
    const tag = await named('/tags', ann, 'weeknight');
    const collection = await named('/collections', ann, 'Winter');
    await api.call('PUT', `/recipes/${ids.pub}/labels`, ann, { categoryId: category, tagIds: [tag] });
    await api.call('PUT', `/collections/${collection}/recipes/${ids.pub}`, ann);
    // Bob's own collection holding Ann's public recipe is not Ann's to export.
    const bobCollection = await named('/collections', bob, 'BOBS COLLECTION');
    await api.call('PUT', `/collections/${bobCollection}/recipes/${ids.pub}`, bob);
    const shop = async (cookie: string, name: string, item: string): Promise<void> => {
      const { id } = (await (await api.call('POST', '/shopping-lists', cookie, { name })).json()) as { id: string };
      await api.call('POST', `/shopping-lists/${id}/items`, cookie, { name: item, quantity: { value: 2 } });
    };
    await shop(ann, 'Saturday', 'potatoes');
    const { id: pantry } = (await (await api.call('PUT', '/pantry', ann)).json()) as { id: string };
    await api.call('POST', `/shopping-lists/${pantry}/items`, ann, { name: 'rice' });
    await shop(bob, 'BOBS LIST', 'BOBS ITEM SECRET');
    const plan = (cookie: string, name: string): Promise<Response> =>
      api.call('POST', '/meal-plan/entries', cookie, { startDate: '2027-01-04', mealSlot: 'lunch', name });
    await plan(ann, 'Leftovers');
    await plan(bob, 'BOBS MEAL SECRET');
    // Bob: a public recipe Ann adapts, a recipe Ann cannot read, and a note on Ann's public recipe.
    ids.bobPub = await create(bob, recipeBody({ name: 'Bob public', image: bobPhoto }));
    await api.call('PUT', `/recipes/${ids.bobPub}/visibility`, bob, { visibility: 'public' });
    ids.bobPriv = await create(bob, recipeBody({ name: 'Bob private SECRET' }));
    await api.call('PUT', `/recipes/${ids.pub}/cooking-note`, bob, { text: 'Bob note SECRET' });
    await api.call('PUT', `/recipes/${ids.bobPub}/cooking-note`, ann, { text: 'Ann note on Bob' });
    const adapted = await api.call('POST', `/recipes/${ids.bobPub}/adaptations`, ann);
    ids.adaptPub = ((await adapted.json()) as { id: string }).id;
    // An adaptation of a recipe that Bob then made Private: Ann may not learn its id.
    ids.bobLater = await create(bob, recipeBody({ name: 'Bob later', image: bobPhoto2 }));
    await api.call('PUT', `/recipes/${ids.bobLater}/visibility`, bob, { visibility: 'public' });
    ids.adaptLost = (
      (await (await api.call('POST', `/recipes/${ids.bobLater}/adaptations`, ann)).json()) as { id: string }
    ).id;
    await t.pool.query('update recipes set visibility = $2 where id = $1', [ids.bobLater, 'private']);
    // As a household meal moved to Ann's plan would: it holds a recipe of Bob's that she cannot read.
    await t.pool.query('update meal_plan_entries set recipe_id = $1 where name = $2', [ids.bobPriv, 'Leftovers']);
    parts = await read(await api.call('GET', '/me/export', ann));
  });
  afterAll(() => t.drop());

  const recipes = (): Exported[] => JSON.parse(text(parts.get('recipes.json')));
  const byId = (id: string | undefined): Exported => {
    const r = recipes().find((x) => x.id === id);
    if (!r) throw new Error(`recipe ${id} not in the export`);
    return r;
  };

  test('signed out is 401', async () => {
    expect((await api.call('GET', '/me/export')).status).toBe(401);
  });

  test('is a no-store attachment with the manifest first', async () => {
    const res = await api.call('GET', '/me/export', bob);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="tanoor-export-\d{4}-\d{2}-\d{2}\.tar\.gz"$/,
    );
    expect([...(await read(res)).keys()][0]).toBe('manifest.json');
  });

  test("holds only the caller's own recipes, with the manifest of Decision 17", () => {
    expect(
      recipes()
        .map((r) => r.id)
        .sort(),
    ).toEqual([ids.pub, ids.priv, ids.adaptPub, ids.adaptLost].sort());
    const m = JSON.parse(text(parts.get('manifest.json')));
    expect(m).toMatchObject({
      format: 'tanoor-export',
      formatVersion: 1,
      owner: { name: 'Ann' },
      recipes: 4,
      preferences: { suitableForDiet: [], allergens: [] },
    });
    expect(m.generator).toMatch(/^tanoor /);
  });

  test('nothing of another account appears: recipes, notes, ids, emails, editors', () => {
    const everything = [...parts.values()].map((b) => text(b)).join('\n');
    expect(everything).not.toContain('SECRET');
    expect(everything).not.toContain(bobId);
    expect(everything).not.toContain(annId); // editor and owner ids are left out
    expect(everything).not.toContain('editorUserId');
    expect(everything).not.toContain('@example.com');
    expect(everything).not.toContain(ids.bobPriv);
    expect(everything).not.toContain(bobPhoto);
    expect(everything).not.toContain(bobPhoto2);
    expect(byId(ids.pub).cookingNote).toBe('Ann note');
    expect(byId(ids.priv).cookingNote).toBeNull();
    expect(everything).not.toContain('BOBS COLLECTION');
  });

  test("a recipe's category, tags and the user's collections holding it are named, without ids", () => {
    expect(byId(ids.pub)).toMatchObject({ category: 'Soups', tags: ['weeknight'], collections: ['Winter'] });
    expect(byId(ids.priv)).toMatchObject({ category: null, tags: [], collections: [] });
  });

  test("the caller's shopping lists and their items are in it, without ids", () => {
    expect(JSON.parse(text(parts.get('shopping-lists.json')))).toEqual([
      {
        name: 'Saturday',
        kind: 'list',
        dateCreated: expect.any(String),
        itemListElement: [{ name: 'potatoes', quantity: { value: 2 }, unitText: null, checked: false }],
      },
      {
        name: 'Pantry',
        kind: 'pantry',
        dateCreated: expect.any(String),
        itemListElement: [
          {
            name: 'rice',
            quantity: null,
            unitText: null,
            checked: false,
            expires: null,
            location: null,
            description: null,
            image: null,
          },
        ],
      },
    ]);
  });

  test("the caller's own planned meals are in it", () => {
    expect(JSON.parse(text(parts.get('meal-plan.json')))).toEqual([
      expect.objectContaining({ startDate: '2027-01-04', startTime: '12:30', mealSlot: 'lunch', name: 'Leftovers' }),
    ]);
    expect(text(parts.get('meal-plan.json'))).not.toContain(ids.bobPriv);
  });

  test('a private and an unlisted recipe of the caller are still hers to take', async () => {
    expect(byId(ids.priv).visibility).toBe('private');
    expect(byId(ids.priv).versions.map((v) => v.version)).toEqual([1]);
    expect(byId(ids.pub).versions.map((v) => v.version)).toEqual([1, 2]);
  });

  test('isBasedOn names a public original and is null for one the caller can no longer read', () => {
    expect(byId(ids.adaptPub).isBasedOn).toEqual({ id: ids.bobPub, name: 'Bob public', author: 'Bob', version: 1 });
    expect(byId(ids.adaptLost).isBasedOn).toBeNull();
    expect(JSON.stringify(byId(ids.adaptLost))).not.toContain(ids.bobLater);
    expect(byId(ids.adaptPub).jsonLd.isBasedOn).toBe(`http://localhost:3000/recipes/${ids.bobPub}`);
  });

  test("photos: the caller's originals the recipes use, bundle-relative, checksums matching", () => {
    const m = JSON.parse(text(parts.get('manifest.json'))) as {
      media: { id: string; file: string; bytes: number; sha256: string; width: number; height: number }[];
    };
    expect(m.media.map((x) => x.id).sort()).toEqual([...annPhotos].sort());
    for (const f of m.media) {
      const bytes = parts.get(f.file);
      expect(f.file).toBe(`media/${f.id}.webp`);
      expect([bytes?.length, sha256Hex(bytes ?? new Uint8Array())]).toEqual([f.bytes, f.sha256]);
      expect([f.width, f.height]).toEqual([120, 90]);
    }
    expect([...parts.keys()].filter((k) => k.startsWith('media/')).length).toBe(2);
    expect(byId(ids.pub).media.sort()).toEqual([...annPhotos].sort());
  });

  test('a photo a household member took of your pantry is yours to take', async () => {
    const hid = await (await api.call('POST', '/households', ann, { name: 'Export' })).json();
    const home = (hid as { id: string }).id;
    const invite = await api.call('POST', `/households/${home}/invites`, ann, { roleName: 'member' });
    const { code } = (await invite.json()) as { code: string };
    await api.call('POST', '/household-invites/accept', bob, { code });
    const { id: pantry } = (await (await api.call('PUT', '/pantry', ann)).json()) as { id: string };
    await api.call('PUT', `/households/${home}/grants/shoppingList/${pantry}`, ann, {});
    const image = await api.readyPhoto(bob);
    const added = await api.call('POST', `/shopping-lists/${pantry}/items`, bob, { name: 'jam', image });
    expect(added.status).toBe(201);

    const res = await api.call('GET', '/me/export', ann);
    const now = await read(res);
    const manifest = JSON.parse(text(now.get('manifest.json'))) as { media: { id: string; file: string }[] };
    expect(manifest.media.map((m) => m.id)).toContain(image);
    expect(now.has(`media/${image}.webp`)).toBe(true);
    expect(text(now.get('shopping-lists.json'))).toContain(image);
  });

  test("every recipe's JSON-LD is a schema.org Recipe with Google's required properties", () => {
    const ld = byId(ids.pub).jsonLd;
    expect(ld['@context']).toBe('https://schema.org');
    expect(ld['@type']).toBe('Recipe');
    expect(typeof ld.name).toBe('string');
    expect(ld.image).toEqual(annPhotos.map((id) => `media/${id}.webp`));
    expect(ld.recipeIngredient).toBeInstanceOf(Array);
    expect(ld.recipeInstructions).toBeInstanceOf(Array);
    expect(ld.author).toEqual({ '@type': 'Person', name: 'Ann' });
    for (const r of recipes()) expect([r.jsonLd['@type'], r.jsonLd.name]).toEqual(['Recipe', r.document.name]);
  });

  test('the document is the lossless one, with media ids', () => {
    expect(byId(ids.pub).document).toMatchObject({
      name: 'Ann public v2',
      image: annPhotos[0],
      gallery: [annPhotos[1]],
    });
  });

  test('exporting is limited to five a minute per user', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < EXPORTS_PER_MINUTE + 1; i++) {
      const res = await api.call('GET', '/me/export', ann);
      statuses.push(res.status);
      await res.arrayBuffer();
    }
    expect(statuses.at(-1)).toBe(429);
  });
});
