import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { createApp } from '@/http';
import { type RecipeApi, recipeApi, recipeBody, testAuth } from '@/testing';

// serveStatic reads paths relative to the working directory (apps/server when these tests run).
const webDir = mkdtempSync('.web-ld-test-');
mkdirSync(join(webDir, 'assets'));
writeFileSync(join(webDir, 'index.html'), '<html><head><title>Tanoor</title></head><body></body></html>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

describe.skipIf(!testDatabaseUrl)('JSON-LD in the served recipe page', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let app: ReturnType<typeof createApp>;
  let ann = '';
  const ids: Record<string, string> = {};

  const get = async (path: string): Promise<string> => await (await app.request(path)).text();
  const ld = (html: string): Record<string, unknown> | null => {
    const m = html.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s);
    return m?.[1] ? JSON.parse(m[1]) : null;
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    app = createApp({ ping: async () => {}, db: t.db, auth: testAuth(t.db), appUrl: 'https://tanoor.test/', webDir });
    ann = await api.signUp('Ann');
    for (const [key, visibility, name] of [
      ['private', 'private', 'Private one'],
      ['unlisted', 'unlisted', 'Unlisted one'],
      ['followers', 'followers', 'Followers one'],
      ['public', 'public', 'Public </script><b>one'],
    ] as const) {
      const image = await api.readyPhoto(ann);
      const res = await api.call('POST', '/recipes', ann, recipeBody({ name, image }));
      const { id } = (await res.json()) as { id: string };
      ids[key] = id;
      if (visibility !== 'private') await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility });
    }
  });
  afterAll(() => t.drop());

  test('Public and Unlisted pages carry one Recipe document with absolute image URLs', async () => {
    for (const key of ['unlisted', 'public']) {
      const html = await get(`/recipes/${ids[key]}`);
      expect(html.match(/application\/ld\+json/g)).toHaveLength(1);
      expect(ld(html)).toMatchObject({ '@type': 'Recipe', author: { name: 'Ann' } });
      const images = ld(html)?.image as string[] | undefined;
      expect(images?.[0]).toStartWith('https://tanoor.test/api/media/');
    }
  });

  test('only the Unlisted page asks not to be indexed', async () => {
    const noindex = '<meta name="robots" content="noindex">';
    expect(await get(`/recipes/${ids.unlisted}`)).toContain(noindex);
    for (const id of [ids.public, ids.private]) expect(await get(`/recipes/${id}`)).not.toContain(noindex);
  });

  test('the cook page asks the same of an Unlisted recipe, and carries no JSON-LD', async () => {
    const html = await get(`/recipes/${ids.unlisted}/cook`);
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(ld(html)).toBeNull();
    for (const id of [ids.public, ids.private]) expect(await get(`/recipes/${id}/cook`)).not.toContain('noindex');
  });

  test('a recipe name cannot close the script', async () => {
    const html = await get(`/recipes/${ids.public}`);
    expect(html).not.toContain('</script><b>');
    expect(ld(html)?.name).toBe('Public </script><b>one');
  });

  test('Private, Followers, unknown and malformed ids get the plain page', async () => {
    for (const id of [ids.private, ids.followers, crypto.randomUUID(), 'new', "x'--"]) {
      const html = await get(`/recipes/${id}`);
      expect(html).toContain('<title>Tanoor</title>');
      expect(ld(html)).toBeNull();
    }
  });

  test('shared pages carry link-preview tags, escaped, with the photo as an absolute URL', async () => {
    const html = await get(`/recipes/${ids.public}`);
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('content="Public &lt;/script&gt;&lt;b&gt;one"');
    expect(html).toContain(`<meta property="og:url" content="https://tanoor.test/recipes/${ids.public}`);
    expect(html).toMatch(/og:image" content="https:\/\/tanoor\.test\/api\/media\//);
    for (const key of ['private', 'followers']) expect(await get(`/recipes/${ids[key]}`)).not.toContain('og:title');
  });

  test('a cook page has preview tags only while it is on and visitors may open it', async () => {
    expect((await api.call('PATCH', '/me/profile', ann, { handle: 'ann', bio: 'Soup & stew.' })).status).toBe(200);
    expect(await get('/u/ann')).not.toContain('og:title');
    await api.call('PATCH', '/me/profile', ann, { profilePublic: true });
    expect(await get('/u/ann')).not.toContain('og:title'); // Explore is closed to visitors
    await repo.updateInstanceSettings(t.db, { exploreSignedOut: true });
    const html = await get('/u/ANN');
    expect(html).toContain('<meta property="og:type" content="profile">');
    expect(html).toContain('og:description" content="Soup &amp; stew."');
    expect(await get('/u/nobody')).not.toContain('og:title');
  });

  test("a recipe names its author's page only while that page is on", async () => {
    const recipe = async (): Promise<{ author: { name: string; handle: string | null } }> =>
      (await api.call('GET', `/recipes/${ids.public}`, '')).json() as never;
    expect((await recipe()).author).toEqual({ name: 'Ann', handle: 'ann' });
    await api.call('PATCH', '/me/profile', ann, { profilePublic: false });
    expect((await recipe()).author).toEqual({ name: 'Ann', handle: null });
  });
});
