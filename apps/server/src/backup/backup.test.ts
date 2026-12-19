import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { collect, gunzip, gzipStream, readTar, sha256Hex, tarChunks } from '@tanoor/core/archive';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { createRestorer } from './restore-service';

type Parts = Map<string, Uint8Array>;
const enc = new TextEncoder();
const json = (v: unknown): Uint8Array => enc.encode(JSON.stringify(v));
const origin = 'http://localhost:3000';

async function read(res: Response): Promise<Parts> {
  const parts: Parts = new Map();
  const bytes = new Uint8Array(await res.arrayBuffer());
  async function* once(): AsyncGenerator<Uint8Array> {
    yield bytes;
  }
  for await (const e of readTar(gunzip(once()))) parts.set(e.name, await collect(e.body, 1 << 30));
  return parts;
}

/** gzip(tar) of the parts, in map order (the manifest stays first because read() keeps the order). */
async function pack(parts: Parts): Promise<Uint8Array> {
  const files = [...parts].map(([name, body]) => ({ name, size: body.length, body }));
  return collect(gzipStream(tarChunks(files)), 1 << 30);
}

interface Manifest {
  [k: string]: unknown;
  tables: Record<string, { rows: number; sha256: string }>;
  media: { key: string; bytes: number; sha256: string }[];
}
const manifestOf = (parts: Parts): Manifest => JSON.parse(new TextDecoder().decode(parts.get('manifest.json')));
const setManifest = (parts: Parts, edit: (m: Manifest) => void): Parts => {
  const copy = new Map(parts);
  const m = manifestOf(parts);
  edit(m);
  copy.set('manifest.json', json(m));
  return copy;
};
/** Rewrites one table consistently (manifest rows and sha follow), so only the content is wrong. */
const editTable = (parts: Parts, table: string, edit: (rows: Record<string, unknown>[]) => void): Parts => {
  const rows = JSON.parse(new TextDecoder().decode(parts.get(`data/${table}.json`))) as Record<string, unknown>[];
  edit(rows);
  const bytes = json(rows);
  const copy = setManifest(parts, (m) => {
    m.tables[table] = { rows: rows.length, sha256: sha256Hex(bytes) };
  });
  copy.set(`data/${table}.json`, bytes);
  return copy;
};

describe.skipIf(!testDatabaseUrl)('backup and restore', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let backup: Parts;
  let photo = '';

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann'); // the first account is the admin
    bob = await api.signUp('Bob');
    // One account past the welcome and one not, so a restore must keep the difference.
    await api.call('PUT', '/me/onboarding', ann, { done: true });
    photo = await api.readyPhoto(ann);
    const res = await api.call('POST', '/recipes', ann, recipeBody({ image: photo }));
    const { id } = (await res.json()) as { id: string };
    await api.call('PUT', `/recipes/${id}/cooking-note`, ann, { text: 'less salt' });
    const named = async (path: string, cookie: string, name: string): Promise<string> =>
      ((await (await api.call('POST', path, cookie, { name })).json()) as { id: string }).id;
    const category = await named('/categories', ann, 'Soups');
    const tag = await named('/tags', ann, 'weeknight');
    const collection = await named('/collections', ann, 'Winter');
    await api.call('PUT', `/recipes/${id}/labels`, ann, { categoryId: category, tagIds: [tag] });
    await api.call('PUT', `/collections/${collection}/recipes/${id}`, ann);
    await api.call('PUT', `/recipes/${id}/favourite`, ann);
    const list = await named('/shopping-lists', ann, 'Saturday');
    await api.call('POST', `/shopping-lists/${list}/items`, ann, { name: 'potatoes', quantity: { value: 2 } });
    const { id: pantry } = (await (await api.call('PUT', '/pantry', ann)).json()) as { id: string };
    await api.call('POST', `/shopping-lists/${pantry}/items`, ann, {
      name: 'rice',
      expires: '2027-03-01',
      location: 'freezer',
      description: 'basmati',
      image: await api.readyPhoto(ann),
    });
    await api.call('POST', '/recipes', bob, recipeBody({ name: 'Bob private' }));
    const household = await named('/households', ann, 'Home');
    await api.call('PUT', `/households/${household}/grants/collection/${collection}`, ann, {
      permissions: { member: 'WritePermission' },
    });
    await api.call('PUT', `/households/${household}/grants/recipe/${id}`, ann, {});
    await api.call('PUT', `/households/${household}/grants/shoppingList/${list}`, ann, {});
    await api.call('PUT', `/households/${household}/grants/shoppingList/${pantry}`, ann, {});
    // One meal on each kind of plan, and changed meal times.
    for (const householdId of [null, household]) {
      await api.call('POST', '/meal-plan/entries', ann, {
        householdId,
        startDate: '2027-01-04',
        mealSlot: 'dinner',
        recipeId: id,
      });
    }
    const slots = ['breakfast', 'lunch', 'snack', 'dinner'].map((slot) => ({ slot, time: '09:00', shown: true }));
    await api.call('PUT', '/meal-plan/settings', ann, { slots });
    // A pending invite: truncated by a restore, never saved.
    await api.call('POST', `/households/${household}/invites`, ann, { roleName: 'member' });
    backup = await read(await api.call('GET', '/admin/backup', ann));
  });
  afterAll(() => t.drop());

  const state = async (): Promise<string> => {
    const { rows } = await repo.dumpTables(t.db);
    const sessions = await t.pool.query('select count(*)::int as n from sessions');
    return JSON.stringify([rows, sessions.rows]);
  };
  const post = (
    cookie: string,
    body: Uint8Array | ReadableStream | null | null,
    type = 'application/gzip',
  ): Response | Promise<Response> =>
    api.app.request('/api/admin/restore', { method: 'POST', headers: { 'content-type': type, origin, cookie }, body });

  /** Posts the archive and checks that it was refused with `status` and the database did not change. */
  async function refused(parts: Parts, status: number, message: RegExp): Promise<void> {
    const before = await state();
    const res = await post(ann, await pack(parts));
    expect([res.status, ((await res.json()) as { error: string }).error]).toEqual([
      status,
      expect.stringMatching(message),
    ]);
    expect(await state()).toBe(before);
  }

  describe('backup', () => {
    test('signed out is 401 and a non-admin is 403', async () => {
      expect((await api.call('GET', '/admin/backup')).status).toBe(401);
      expect((await api.call('GET', '/admin/backup', bob)).status).toBe(403);
    });

    test('the archive has the manifest first, every table and every photo file, with matching checksums', async () => {
      expect([...backup.keys()][0]).toBe('manifest.json');
      const m = manifestOf(backup);
      expect(m).toMatchObject({ format: 'tanoor-backup', formatVersion: 1 });
      expect(Object.keys(m.tables).sort()).toEqual(repo.BACKUP_TABLES.slice().sort());
      for (const [name, { rows, sha256 }] of Object.entries(m.tables)) {
        const bytes = backup.get(`data/${name}.json`) ?? new Uint8Array();
        expect(sha256Hex(bytes)).toBe(sha256);
        expect((JSON.parse(new TextDecoder().decode(bytes)) as unknown[]).length).toBe(rows);
      }
      // A recipe photo and a pantry photo, three files each.
      expect(m.media.length).toBe(6);
      for (const f of m.media) expect(sha256Hex(backup.get(`media/${f.key}`) ?? new Uint8Array())).toBe(f.sha256);
      expect(m.schemaMigrations).toBe(await repo.countMigrations(t.db));
    });

    test('sessions and invites are not in it, and the password hash is only there', async () => {
      expect([...backup.keys()].filter((k) => /session|invite|verification/.test(k))).toEqual([]);
      const accounts = JSON.parse(new TextDecoder().decode(backup.get('data/accounts.json'))) as { password: string }[];
      const hash = accounts[0]?.password ?? '';
      expect(hash.length).toBeGreaterThan(20);
      for (const path of ['/auth/get-session', '/recipes', '/admin/instance']) {
        expect(await (await api.call('GET', path, ann)).text()).not.toContain(hash);
      }
    });

    test('a photo file missing from storage fails the backup instead of skipping it', async () => {
      const key = manifestOf(backup).media[0]?.key ?? '';
      const bytes = await api.storage.get(key);
      await api.storage.delete(key);
      try {
        expect((await api.call('GET', '/admin/backup', ann)).status).toBe(500);
      } finally {
        if (bytes) await api.storage.put(key, bytes);
      }
    });

    test('categories, tags, collections and favourites are saved; the generated search column is not', () => {
      const rows = (t: string): Record<string, unknown>[] =>
        JSON.parse(new TextDecoder().decode(backup.get(`data/${t}.json`)));
      for (const t of ['categories', 'tags', 'collections', 'recipe_tags', 'collection_recipes', 'recipe_favourites']) {
        expect(rows(t).length, t).toBe(1);
      }
      expect(rows('categories')[0]?.name).toBe('Soups');
      const recipe = rows('recipes').find((r) => r.name === 'Lentil soup');
      expect(recipe?.categoryId).toBe(rows('categories')[0]?.id);
      expect(recipe?.ingredientText).toContain('red lentils');
      expect(recipe && 'searchVector' in recipe).toBe(false);
    });

    test('the response is a no-store attachment', async () => {
      const res = await api.call('GET', '/admin/backup', ann);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('content-disposition')).toMatch(
        /^attachment; filename="tanoor-backup-\d{4}-\d{2}-\d{2}\.tar\.gz"$/,
      );
      await res.arrayBuffer();
    });
  });

  describe('restore refuses, and changes nothing', () => {
    test('a non-admin gets 403 and the body is never read; signed out gets 401', async () => {
      let pulled = false;
      const body = new ReadableStream<Uint8Array>(
        {
          pull(c): void {
            pulled = true;
            c.close();
          },
        },
        { highWaterMark: 0 },
      );
      const before = await state();
      expect((await post(bob, body)).status).toBe(403);
      expect(pulled).toBe(false);
      expect((await post('', await pack(backup))).status).toBe(401);
      expect(await state()).toBe(before);
    });

    test('the wrong content type', async () => {
      const res = await post(ann, await pack(backup), 'application/json');
      expect(res.status).toBe(400);
    });

    test('bad gzip, and an empty body', async () => {
      const before = await state();
      expect((await post(ann, enc.encode('not a gzip file'))).status).toBe(400);
      expect((await post(ann, new Uint8Array())).status).toBe(400);
      expect(await state()).toBe(before);
    });

    test('a manifest that is not first', async () => {
      const reordered: Parts = new Map([...backup].reverse());
      await refused(reordered, 400, /manifest\.json/);
    });

    test('the wrong format, and a newer format version', async () => {
      await refused(
        setManifest(backup, (m) => {
          m.format = 'something-else';
        }),
        400,
        /not a Tanoor backup/,
      );
      await refused(
        setManifest(backup, (m) => {
          m.formatVersion = 2;
        }),
        400,
        /format version 2/,
      );
    });

    test('a migration count that differs is 409 and names both', async () => {
      const mine = await repo.countMigrations(t.db);
      await refused(
        setManifest(backup, (m) => {
          m.schemaMigrations = mine + 1;
        }),
        409,
        new RegExp(`${mine + 1} database migrations and this Tanoor has ${mine}`),
      );
    });

    test('a checksum that does not match', async () => {
      const copy = new Map(backup);
      copy.set('data/recipes.json', json([]));
      await refused(copy, 400, /checksum/);
      const media = manifestOf(backup).media[0];
      const flipped = new Map(backup);
      const bytes = (backup.get(`media/${media?.key}`) ?? new Uint8Array()).slice();
      bytes[10] = (bytes[10] ?? 0) ^ 1;
      flipped.set(`media/${media?.key}`, bytes);
      await refused(flipped, 400, /checksum/);
    });

    test('a media entry whose size differs from the manifest, and a variant row with no file', async () => {
      const media = manifestOf(backup).media[0];
      await refused(
        setManifest(backup, (m) => {
          if (m.media[0]) m.media[0].bytes += 1;
        }),
        400,
        /declared size/,
      );
      const without = setManifest(backup, (m) => {
        m.media = m.media.filter((f) => f.key !== media?.key);
      });
      without.delete(`media/${media?.key}`);
      await refused(without, 400, /no file for/);
    });

    test('a restore that fails before it starts does not leave the lock held', async () => {
      const saved = process.env.TMPDIR;
      process.env.TMPDIR = '/nonexistent-tanoor-tmp';
      try {
        expect((await post(ann, await pack(backup))).status).toBe(500);
      } finally {
        if (saved === undefined) delete process.env.TMPDIR;
        else process.env.TMPDIR = saved;
      }
      const res = await post(ann, enc.encode('not a gzip file'));
      expect(res.status).toBe(400); // not 409: the lock was released
    });

    test('a listed file that is missing, and an unlisted one', async () => {
      const media = manifestOf(backup).media[0];
      const missing = new Map(backup);
      missing.delete(`media/${media?.key}`);
      await refused(missing, 400, /missing media/);
      const extra = new Map(backup);
      extra.set('media/stray/file.webp', enc.encode('x'));
      await refused(extra, 400, /unlisted file/);
    });

    test('an unsafe media key', async () => {
      await refused(
        setManifest(backup, (m) =>
          m.media.push({ key: '../escape.webp', bytes: 0, sha256: sha256Hex(new Uint8Array()) }),
        ),
        400,
        /unsafe media key/,
      );
    });

    test('a row with an unknown column, a bad value, or a recipe whose owner does not exist', async () => {
      await refused(
        editTable(backup, 'users', (r) => {
          r[0] = { ...r[0], extra: 1 };
        }),
        400,
        /users row 1/,
      );
      await refused(
        editTable(backup, 'users', (r) => {
          r[0] = { ...r[0], role: 'root' };
        }),
        400,
        /users row 1/,
      );
      await refused(
        editTable(backup, 'recipes', (r) => {
          r[0] = { ...r[0], ownerUserId: 'ghost' };
        }),
        400,
        /ownerUserId is not in the backup/,
      );
      await refused(
        editTable(backup, 'shopping_list_items', (r) => {
          r[0] = { ...r[0], image: crypto.randomUUID() };
        }),
        400,
        /image is not in the backup/,
      );
      await refused(
        editTable(backup, 'media_variants', (r) => r.pop()),
        400,
        /belongs to no photo/,
      );
      await refused(
        editTable(backup, 'recipe_tags', (r) => {
          r[0] = { ...r[0], tagId: crypto.randomUUID() };
        }),
        400,
        /tagId is not in the backup/,
      );
      await refused(
        editTable(backup, 'recipes', (r) => {
          r[0] = { ...r[0], categoryId: crypto.randomUUID() };
        }),
        400,
        /categoryId is not in the backup/,
      );
    });

    test('a backup with no admin', async () => {
      await refused(
        editTable(backup, 'users', (r) => {
          for (const u of r) u.role = 'user';
        }),
        400,
        /no admin/,
      );
    });

    test('an upload over the cap', async () => {
      const before = await state();
      const restorer = createRestorer({ db: t.db, storage: api.storage, maxBytes: 100 });
      const bytes = await pack(backup);
      await expect(restorer.restore(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream(), null, 'x')).rejects.toThrow(
        /over/,
      );
      await expect(
        restorer.restore(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream(), bytes.length, 'x'),
      ).rejects.toThrow(/over/);
      expect(await state()).toBe(before);
    });

    test('a failure inside the transaction rolls everything back', async () => {
      // Valid for every check made before the write, but two rows share one primary key.
      const dup = editTable(backup, 'media_variants', (r) => void r.push({ ...r[0] }));
      const before = await state();
      const res = await post(ann, await pack(dup));
      // media_variants has a repeated storage key, which the relation check catches first (still 400).
      expect(res.status).toBe(400);
      expect(await state()).toBe(before);
      // A recipe version whose number repeats passes every check and fails on the unique index.
      const clash = editTable(backup, 'recipe_versions', (r) => void r.push({ ...r[0], id: crypto.randomUUID() }));
      const res2 = await post(ann, await pack(clash));
      expect(res2.status).toBe(500);
      expect(await state()).toBe(before);
    });

    test('a second restore while one runs is 409', async () => {
      let open!: ReadableStreamDefaultController<Uint8Array>;
      const slow = new ReadableStream<Uint8Array>({
        start: (c): void => {
          open = c;
        },
      });
      const first = post(ann, slow);
      await Bun.sleep(100);
      const second = await post(ann, await pack(backup));
      expect(second.status).toBe(409);
      open.close();
      expect((await first).status).toBe(400); // the empty upload is not an archive
    });
  });

  describe('restore into a second instance', () => {
    let t2: FreshDb;
    let api2: RecipeApi;
    let zed = '';
    beforeAll(async () => {
      t2 = await freshDb();
      api2 = recipeApi(t2);
      zed = await api2.signUp('Zed');
      await api2.call('POST', '/recipes', zed, recipeBody({ name: 'Zed soup' }));
    });
    afterAll(() => t2.drop());

    test('replaces the rows and photo files, signs everyone out and keeps the data identical', async () => {
      // API tokens are credentials and are never in a backup: a restore clears them like sessions.
      expect((await api2.call('POST', '/api-tokens', zed, { name: 'Zed', scopes: ['recipes:read'] })).status).toBe(201);
      // Passkeys are credentials too.
      await t2.pool.query(
        `insert into passkeys (id, public_key, user_id, credential_id, counter, device_type, backed_up)
         select 'pk1', 'key', id, 'cred1', 0, 'singleDevice', false from users limit 1`,
      );
      const res = await api2.app.request('/api/admin/restore', {
        method: 'POST',
        headers: { 'content-type': 'application/gzip', origin, cookie: zed },
        body: (await pack(backup)) as Uint8Array<ArrayBuffer>,
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { restored: Record<string, number>; signedOut: boolean };
      expect(body.signedOut).toBe(true);
      expect(body.restored.users).toBe(2);
      expect(body.restored.recipes).toBe(2);
      expect([body.restored.categories, body.restored.tags, body.restored.collections]).toEqual([1, 1, 1]);
      expect([body.restored.shopping_lists, body.restored.shopping_list_items]).toEqual([2, 2]);
      expect([body.restored.meal_plan_entries, body.restored.meal_plan_settings]).toEqual([2, 1]);

      const [a, b] = await Promise.all([repo.dumpTables(t.db), repo.dumpTables(t2.db)]);
      expect(JSON.stringify(b.rows)).toBe(JSON.stringify(a.rows));
      // Zed's session is gone, and Zed's recipe with the old account.
      expect((await api2.call('GET', '/admin/instance', zed)).status).toBe(401);
      expect((await t2.pool.query('select count(*)::int as n from sessions')).rows[0]?.n).toBe(0);
      expect((await t2.pool.query('select count(*)::int as n from api_tokens')).rows[0]?.n).toBe(0);
      expect((await t2.pool.query('select count(*)::int as n from passkeys')).rows[0]?.n).toBe(0);
      // The photo is readable from the second instance's storage, to its owner.
      const variant = manifestOf(backup).media.find((f) => f.key.includes('display'));
      expect(await api2.storage.get(variant?.key ?? '')).toEqual(backup.get(`media/${variant?.key}`) ?? null);
      // Ann can sign in again with her old password.
      const login = await api2.call('POST', '/auth/sign-in/email', '', {
        email: (JSON.parse(new TextDecoder().decode(backup.get('data/users.json'))) as { email: string }[])[0]?.email,
        password: 'correct horse battery',
      });
      expect(login.status).toBe(200);
    });
  });
});
