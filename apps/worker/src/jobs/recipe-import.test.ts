import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { clean, emptyDocument } from '@tanoor/core/import';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { FetchError } from '../import/fetch';
import { type ImportDeps, importRecipe, isSound, jsonLdBlocks, pluginNotes } from './recipe-import';

const recipe = { '@type': 'Recipe', name: 'Soup', recipeIngredient: ['2 cups lentils'], recipeInstructions: 'Boil.' };
const html = `<html><head><script type="application/ld+json">${JSON.stringify(recipe)}</script></head></html>`;

test('jsonLdBlocks takes JSON-LD scripts only', () => {
  expect(jsonLdBlocks(`<script>var a</script>${html}`)).toEqual([JSON.stringify(recipe)]);
});

test('pluginNotes takes the first WP Recipe Maker card, a line per paragraph', () => {
  const card = `<div class="wprm-recipe-notes-container"><h3 class="wprm-recipe-notes-header">Recipe Notes:</h3>
<div class="wprm-recipe-notes"><span style="display: block;">1. Use <a href="#">jasmine</a> rice.</span><div class="wprm-spacer"></div>
<span style="display: block;">2. Or cranberries.</span></div></div>`;
  const lines = clean(pluginNotes(`<p>Story</p>${card}${card}<p>After</p>`))
    .split('\n')
    .map((l) => l.trim());
  expect(lines.filter(Boolean)).toEqual(['1. Use jasmine rice.', '2. Or cranberries.']);
  expect(pluginNotes('<p>No card here</p>')).toBe('');
});

test('isSound refuses a number JSON cannot hold', () => {
  const document = emptyDocument('Soup');
  expect(isSound(document)).toBe(true);
  expect(isSound({ ...document, recipeYield: { value: Number.POSITIVE_INFINITY, unitText: 'servings' } })).toBe(false);
});

describe.skipIf(!testDatabaseUrl)('recipe import job', () => {
  let t: FreshDb;
  beforeAll(async () => {
    t = await freshDb();
    await t.pool.query("insert into users (id, name, email) values ('ann', 'ann', 'ann@example.com')");
  });
  afterAll(() => t.drop());

  const queued = async (url = 'https://example.com/soup'): Promise<string> =>
    (await repo.insertImport(t.db, { id: crypto.randomUUID(), ownerUserId: 'ann', url })).id;
  const deps = (fetchText: ImportDeps['fetchText']): ImportDeps => ({ db: t.db, fetchText });
  const count = async (): Promise<number> => (await t.pool.query('select count(*)::int as n from recipes')).rows[0].n;

  test('saves a draft with its source and what is unchecked, once however often it runs', async () => {
    const id = await queued();
    const d = deps(async () => html);
    const before = await count();
    await Promise.all([importRecipe(d, id, false), importRecipe(d, id, false)]);
    await importRecipe(d, id, false);
    expect(await count()).toBe(before + 1);
    const done = await repo.findImport(t.db, id);
    expect(done?.state).toBe('ready');
    const saved = await repo.findRecipe(t.db, done?.recipeId ?? '');
    expect(saved).toMatchObject({ name: 'Soup', visibility: 'private', isBasedOnUrl: 'https://example.com/soup' });
    expect(saved?.unverifiedFields).toContain('recipeIngredient');
    expect((await repo.findVersion(t.db, done?.recipeId ?? '', 1))?.version).toBe(1);
  });

  test('a page without a recipe or a refused address fails and writes nothing', async () => {
    const before = await count();
    const none = await queued();
    await importRecipe(
      deps(async () => '<html></html>'),
      none,
      false,
    );
    expect(await repo.findImport(t.db, none)).toMatchObject({ state: 'failed', failure: 'no_recipe', recipeId: null });
    const refused = await queued();
    await importRecipe(
      deps(() => Promise.reject(new FetchError('refused', 'private'))),
      refused,
      false,
    );
    expect(await repo.findImport(t.db, refused)).toMatchObject({ state: 'failed', failure: 'unreachable' });
    expect(await count()).toBe(before);
  });

  test('a network error is retried, and fails the import on the last attempt', async () => {
    const id = await queued();
    const d = deps(() => Promise.reject(new FetchError('network', 'reset')));
    await expect(importRecipe(d, id, false)).rejects.toThrow('reset');
    expect((await repo.findImport(t.db, id))?.state).toBe('processing');
    await importRecipe(d, id, true);
    expect(await repo.findImport(t.db, id)).toMatchObject({ state: 'failed', failure: 'unreachable' });
  });

  test('a YouTube link asks oEmbed and saves a draft to finish', async () => {
    const asked: string[] = [];
    const id = await queued('https://youtu.be/jNQXAC9IVRw');
    await importRecipe(
      deps(async (url) => {
        asked.push(url);
        return JSON.stringify({ title: 'Me at the zoo', author_name: 'jawed' });
      }),
      id,
      false,
    );
    expect(asked).toEqual([
      'https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DjNQXAC9IVRw',
    ]);
    const saved = await repo.findRecipe(t.db, (await repo.findImport(t.db, id))?.recipeId ?? '');
    expect(saved).toMatchObject({ name: 'Me at the zoo', isBasedOnUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' });

    const gone = await queued('https://youtu.be/aaaaaaaaaaa');
    await importRecipe(
      deps(() => Promise.reject(new FetchError('status', 'answered 404', 404))),
      gone,
      false,
    );
    expect(await repo.findImport(t.db, gone)).toMatchObject({ state: 'failed', failure: 'video_unavailable' });
  });

  test('an oEmbed answer that is not JSON fails at once', async () => {
    const id = await queued('https://youtu.be/bbbbbbbbbbb');
    await importRecipe(
      deps(async () => '<html>Sorry</html>'),
      id,
      false,
    );
    expect(await repo.findImport(t.db, id)).toMatchObject({ state: 'failed', failure: 'video_unavailable' });
  });
});
