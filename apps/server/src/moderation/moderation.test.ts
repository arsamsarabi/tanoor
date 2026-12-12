import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { SIGN_UPS_CLOSED } from '@/auth/auth';
import { createApp } from '@/http';
import { type RecipeApi, recipeApi, recipeBody, testAuth } from '@/testing';
import { REPORT_LIMIT } from './routes';

describe.skipIf(!testDatabaseUrl)('reports and moderation', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let admin = '';
  let ann = '';
  let bob = '';
  let cy = '';
  let pub = '';
  let cover = '';
  let privateId = '';

  const report = (id: string, cookie: string, body: unknown = { reason: 'spam', note: 'ads' }): Promise<Response> =>
    api.call('POST', `/recipes/${id}/report`, cookie, body);
  const reportRows = async (): Promise<number> =>
    Number((await t.pool.query('select count(*) from recipe_reports')).rows[0].count);

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    admin = await api.signUp('Admin');
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    cy = await api.signUp('Cy');
    await repo.updateInstanceSettings(t.db, { reportButton: true });
    cover = await api.readyPhoto(ann);
    pub = (
      (await (await api.call('POST', '/recipes', ann, recipeBody({ name: 'Ann public', image: cover }))).json()) as {
        id: string;
      }
    ).id;
    expect((await api.call('PUT', `/recipes/${pub}/visibility`, ann, { visibility: 'public' })).status).toBe(200);
    privateId = (
      (await (await api.call('POST', '/recipes', ann, recipeBody({ name: 'Ann secret' }))).json()) as { id: string }
    ).id;
  });
  afterAll(() => t.drop());

  test('reporting needs an account, a readable recipe that is not your own, and the setting on', async () => {
    expect((await report(pub, '')).status).toBe(401);
    expect(await (await report(pub, ann)).json()).toEqual({ error: "You can't report your own recipe." });
    const secret = await report(privateId, bob);
    const missing = await report(crypto.randomUUID(), bob);
    // A Private recipe looks exactly like one that does not exist.
    expect([secret.status, await secret.json()]).toEqual([missing.status, await missing.json()]);
    expect(missing.status).toBe(404);
    expect(await reportRows()).toBe(0);
    await repo.updateInstanceSettings(t.db, { reportButton: false });
    const off = await report(pub, bob);
    expect(off.status).toBe(403);
    await repo.updateInstanceSettings(t.db, { reportButton: true });
  });

  test('bad bodies are refused', async () => {
    for (const body of [
      { reason: 'rude', note: null },
      { reason: 'spam', note: 'x'.repeat(501) },
      { reason: 'spam' },
      { reason: 'spam', note: null, userId: 'x' },
    ])
      expect((await report(pub, bob, body)).status).toBe(400);
    expect(await reportRows()).toBe(0);
  });

  test('a repeat report is accepted and changes nothing', async () => {
    expect((await report(pub, bob)).status).toBe(204);
    expect((await report(pub, bob, { reason: 'offensive', note: null })).status).toBe(204);
    expect(await reportRows()).toBe(1);
  });

  test('the queue is admin-only, shows the report and never names the reporter', async () => {
    expect((await api.call('GET', '/admin/moderation')).status).toBe(401);
    for (const cookie of [ann, bob]) {
      expect((await api.call('GET', '/admin/moderation', cookie)).status).toBe(403);
      expect((await api.call('GET', '/admin/usage', cookie)).status).toBe(403);
      expect((await api.call('PUT', `/admin/recipes/${pub}/hidden`, cookie, { hidden: true })).status).toBe(403);
      expect((await api.call('POST', `/admin/recipes/${pub}/dismiss`, cookie)).status).toBe(403);
      expect((await api.call('DELETE', `/admin/recipes/${pub}`, cookie)).status).toBe(403);
    }
    const res = await api.call('GET', '/admin/moderation', admin);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject([
      {
        recipe: { id: pub, name: 'Ann public', ownerName: 'Ann' },
        hidden: false,
        openReports: 1,
        reports: [{ reason: 'spam', note: 'ads' }],
      },
    ]);
    expect(text).not.toContain('Bob');
    expect(text).not.toContain(bob);
    // The owner's own view of the recipe carries no report data.
    expect(await (await api.call('GET', `/recipes/${pub}`, ann)).text()).not.toContain('ads');
    expect((await api.call('POST', `/admin/recipes/${crypto.randomUUID()}/dismiss`, admin)).status).toBe(404);
  });

  test('hiding makes the recipe unreachable for everyone but its owner and an admin, on every read path', async () => {
    expect((await api.call('PUT', `/admin/recipes/${pub}/hidden`, admin, { hidden: true })).status).toBe(204);
    for (const cookie of ['', bob, cy]) {
      expect((await api.call('GET', `/recipes/${pub}`, cookie)).status).toBe(404);
      expect((await api.call('GET', `/media/${cover}/display`, cookie)).status).toBe(404);
      expect((await api.call('GET', `/recipes/${pub}/cooking-note`, cookie || undefined)).status).toBe(
        cookie ? 404 : 401,
      );
      expect((await report(pub, cookie)).status).toBe(cookie ? 404 : 401);
    }
    expect((await api.call('POST', `/recipes/${pub}/adaptations`, bob)).status).toBe(404);
    const explore = (await (await api.call('GET', '/explore', bob)).json()) as { items: { id: string }[] };
    expect(explore.items.map((i) => i.id)).not.toContain(pub);
    const own = (await (await api.call('GET', `/recipes/${pub}`, ann)).json()) as { hidden: boolean };
    expect(own.hidden).toBe(true);
    expect((await api.call('GET', `/media/${cover}/display`, ann)).status).toBe(200);
    expect((await api.call('GET', `/recipes/${pub}`, admin)).status).toBe(200);
    // Hiding resolved the reports; the recipe stays in the queue while hidden.
    const queue = (await (await api.call('GET', '/admin/moderation', admin)).json()) as {
      hidden: boolean;
      openReports: number;
    }[];
    expect(queue).toMatchObject([{ hidden: true, openReports: 0 }]);
    // The owner cannot undo it by changing visibility.
    expect((await api.call('PUT', `/recipes/${pub}/visibility`, ann, { visibility: 'unlisted' })).status).toBe(200);
    expect((await api.call('GET', `/recipes/${pub}`, bob)).status).toBe(404);
  });

  test('unhiding shows it again', async () => {
    expect((await api.call('PUT', `/admin/recipes/${pub}/hidden`, admin, { hidden: false })).status).toBe(204);
    expect((await api.call('GET', `/recipes/${pub}`, bob)).status).toBe(200);
    expect(await (await api.call('GET', '/admin/moderation', admin)).json()).toEqual([]);
  });

  test('dismissing closes the reports and keeps the recipe', async () => {
    await t.pool.query('delete from recipe_reports');
    expect((await report(pub, cy)).status).toBe(204);
    expect((await api.call('POST', `/admin/recipes/${pub}/dismiss`, admin)).status).toBe(204);
    expect(await (await api.call('GET', '/admin/moderation', admin)).json()).toEqual([]);
    expect((await api.call('GET', `/recipes/${pub}`, bob)).status).toBe(200);
  });

  test('removing deletes the recipe whoever owns it, with its reports', async () => {
    expect((await report(pub, cy)).status).toBe(204);
    expect((await api.call('DELETE', `/admin/recipes/${pub}`, admin)).status).toBe(204);
    expect((await api.call('GET', `/recipes/${pub}`, ann)).status).toBe(404);
    expect(await reportRows()).toBe(0);
    expect((await api.call('DELETE', `/admin/recipes/${pub}`, admin)).status).toBe(404);
  });

  test('reports are rate limited per account', async () => {
    const eve = await api.signUp('Eve');
    const statuses: number[] = [];
    for (let i = 0; i <= REPORT_LIMIT.limit; i++) statuses.push((await report(crypto.randomUUID(), eve)).status);
    expect(statuses.slice(0, REPORT_LIMIT.limit).every((s) => s === 404)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    // Another account is not affected.
    expect((await report(crypto.randomUUID(), await api.signUp('Fay'))).status).toBe(404);
  });

  test('usage warns at the soft limits but nothing is blocked', async () => {
    const tight = createApp({
      ping: async () => {},
      db: t.db,
      auth: testAuth(t.db),
      appUrl: 'http://localhost:3000',
      softLimits: { users: 7, storageBytes: 1 },
    });
    const res = await tight.request('/api/admin/usage', {
      headers: { cookie: admin, origin: 'http://localhost:3000' },
    });
    const usage = (await res.json()) as {
      users: { used: number; limit: number; level: string };
      storage: { usedBytes: number; level: string };
    };
    expect(usage.users).toEqual({ used: 6, limit: 7, level: 'near' });
    expect(usage.storage.level).toBe('over');
    expect(usage.storage.usedBytes).toBeGreaterThan(0);
    // Over the storage limit, saving a recipe and signing up still work.
    expect((await api.call('POST', '/recipes', ann, recipeBody())).status).toBe(201);
    expect((await api.call('GET', '/admin/usage', admin)).status).toBe(200);
    expect(await api.signUp('Di')).toContain('better-auth');
  });

  test('locking registration turns self sign-ups away; the admin-only user creation stays admin-only', async () => {
    const lock = await api.call('PATCH', '/admin/instance', admin, { registration: 'single_user' });
    expect(((await lock.json()) as { registration: string }).registration).toBe('single_user');
    const signUp = await api.call('POST', '/auth/sign-up/email', '', {
      email: 'late@example.com',
      password: 'correct horse battery',
      name: 'Late',
    });
    expect(signUp.status).toBe(400);
    expect(((await signUp.json()) as { message: string }).message).toBe(SIGN_UPS_CLOSED);
    const create = { email: 'made@example.com', password: 'correct horse battery', name: 'Made', role: 'user' };
    expect((await api.call('POST', '/auth/admin/create-user', '', create)).status).not.toBe(200);
    expect((await api.call('POST', '/auth/admin/create-user', bob, create)).status).not.toBe(200);
    expect(
      await t.pool
        .query("select 1 from users where email in ('late@example.com','made@example.com')")
        .then((r) => r.rowCount),
    ).toBe(0);
  });

  test('an admin may review a hidden shared recipe and its photos, but not use it, and never see a hidden Private one', async () => {
    const image = await api.readyPhoto(ann);
    const mk = async (visibility: string): Promise<string> => {
      const { id } = (await (
        await api.call('POST', '/recipes', ann, recipeBody({ name: visibility, image }))
      ).json()) as {
        id: string;
      };
      if (visibility !== 'private') await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility });
      return id;
    };
    // The photo belongs to one recipe, so the Private one has none: it only needs to exist.
    const shared = await mk('public');
    const secret = (
      (await (await api.call('POST', '/recipes', ann, recipeBody({ name: 'secret' }))).json()) as { id: string }
    ).id;
    for (const id of [shared, secret]) await api.call('PUT', `/admin/recipes/${id}/hidden`, admin, { hidden: true });
    expect((await api.call('GET', `/recipes/${shared}`, admin)).status).toBe(200);
    expect((await api.call('GET', `/media/${image}/display`, admin)).status).toBe(200);
    const cache = (await api.call('GET', `/media/${image}/display`, ann)).headers.get('cache-control');
    expect(cache).toContain('private');
    expect((await api.call('GET', `/recipes/${secret}`, admin)).status).toBe(404);
    // Reviewing is reading only: no copying it, favouriting it or filing it.
    expect((await api.call('POST', `/recipes/${shared}/adaptations`, admin)).status).toBe(404);
  });

  test('a report an admin already closed can be made again', async () => {
    const image = await api.readyPhoto(ann);
    const { id } = (await (await api.call('POST', '/recipes', ann, recipeBody({ name: 'again', image }))).json()) as {
      id: string;
    };
    await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility: 'public' });
    // The lock test above closed sign-ups; open them again for one more cook.
    await repo.updateInstanceSettings(t.db, { registration: 'open' });
    const gina = await api.signUp('Gina');
    expect((await report(id, gina)).status).toBe(204);
    await api.call('POST', `/admin/recipes/${id}/dismiss`, admin);
    expect((await report(id, gina, { reason: 'other', note: 'worse now' })).status).toBe(204);
    const queue = (await (await api.call('GET', '/admin/moderation', admin)).json()) as {
      recipe: { id: string };
      openReports: number;
    }[];
    expect(queue.find((q) => q.recipe.id === id)?.openReports).toBe(1);
  });
});
