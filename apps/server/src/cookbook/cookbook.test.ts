import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { MAX_RECIPES } from './cookbook-service';
import { COOKBOOKS_PER_MINUTE } from './routes';

const latin1 = new TextDecoder('latin1');

describe.skipIf(!testDatabaseUrl)('cookbook PDF', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = '';
  let bob = '';
  let carol = '';
  const ids = { soup: '', bread: '', annPrivate: '', bobPrivate: '', bobPublic: '' };
  let collection = '';

  const create = async (cookie: string, name: string, over: Record<string, unknown> = {}): Promise<string> =>
    ((await (await api.call('POST', '/recipes', cookie, recipeBody({ name, ...over }))).json()) as { id: string }).id;
  const get = (cookie: string, query: string): Promise<Response> => api.call('GET', `/me/cookbook${query}`, cookie);
  const pdf = async (res: Response): Promise<string> => latin1.decode(new Uint8Array(await res.arrayBuffer()));

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    carol = await api.signUp('Carol');
    const photo = await api.readyPhoto(ann);
    ids.soup = await create(ann, 'Ann lentil soup', { image: photo });
    ids.bread = await create(ann, 'Ann flatbread');
    ids.annPrivate = await create(ann, 'Ann private');
    ids.bobPrivate = await create(bob, 'Bob private SECRET');
    ids.bobPublic = await create(bob, 'Bob public stew');
    await api.call('PUT', `/recipes/${ids.bobPublic}/visibility`, bob, { visibility: 'public' });
    collection = ((await (await api.call('POST', '/collections', ann, { name: 'Winter' })).json()) as { id: string })
      .id;
    await api.call('PUT', `/collections/${collection}/recipes/${ids.soup}`, ann);
    await api.call('PUT', `/collections/${collection}/recipes/${ids.bread}`, ann);
  });
  afterAll(() => t.drop());

  test('a PDF of the picked recipes, with the photo embedded as a JPEG', async () => {
    const res = await get(ann, `?recipe=${ids.soup}&recipe=${ids.bread}&title=Family`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toContain('.pdf');
    const body = await pdf(res);
    expect(body.startsWith('%PDF')).toBe(true);
    expect(body).toContain('Ann lentil soup, Ann flatbread');
    expect(body).toContain('/DCTDecode');
  });

  test('photos=false leaves the images out', async () => {
    const body = await pdf(await get(ann, `?recipe=${ids.soup}&photos=false`));
    expect(body).not.toContain('/DCTDecode');
  });

  test('a recipe the caller may not read is left out, public ones of others go in', async () => {
    const body = await pdf(await get(ann, `?recipe=${ids.soup}&recipe=${ids.bobPrivate}&recipe=${ids.bobPublic}`));
    expect(body).toContain('Ann lentil soup, Bob public stew');
    expect(body).not.toContain('SECRET');
  });

  test('only unreadable or unknown recipes answer 404, the same for both', async () => {
    const privateRes = await get(ann, `?recipe=${ids.bobPrivate}`);
    const unknownRes = await get(ann, `?recipe=${crypto.randomUUID()}`);
    expect(privateRes.status).toBe(404);
    expect(unknownRes.status).toBe(404);
    expect(await privateRes.json()).toEqual(await unknownRes.json());
  });

  test('a collection, and the whole library, give their recipes alphabetically', async () => {
    const col = await pdf(await get(ann, `?collection=${collection}`));
    expect(col).toContain('Ann flatbread, Ann lentil soup');
    expect(col).not.toContain('Ann private');
    const all = await pdf(await get(ann, ''));
    expect(all).toContain('Ann flatbread, Ann lentil soup, Ann private');
    expect(all).not.toContain('Bob');
  });

  test("someone else's collection is a 404, and an empty library too", async () => {
    expect((await get(bob, `?collection=${collection}`)).status).toBe(404);
    expect((await get(carol, '')).status).toBe(404);
  });

  test('bad input answers 400', async () => {
    expect((await get(ann, `?recipe=${ids.soup}&collection=${collection}`)).status).toBe(400);
    expect((await get(ann, '?recipe=not-a-uuid')).status).toBe(400);
    expect((await get(ann, '?size=A0')).status).toBe(400);
    const many = Array.from({ length: MAX_RECIPES + 1 }, () => `recipe=${crypto.randomUUID()}`).join('&');
    expect((await get(ann, `?${many}`)).status).toBe(400);
  });

  test('a library over the cap is refused, not cut short', async () => {
    const erin = await api.signUp('Erin');
    for (let i = 0; i <= MAX_RECIPES; i++) await create(erin, `Dish ${i}`);
    const res = await get(erin, '');
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain(`${MAX_RECIPES}`);
  });

  test('needs a session', async () => {
    expect((await get('', '')).status).toBe(401);
  });

  test('is limited per user', async () => {
    const dave = await api.signUp('Dave');
    await create(dave, 'Dave dish');
    for (let i = 0; i < COOKBOOKS_PER_MINUTE; i++) expect((await get(dave, '')).status).toBe(200);
    expect((await get(dave, '')).status).toBe(429);
  });
});
