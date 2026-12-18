import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { VISIBILITIES } from '@tanoor/core/instance';
import {
  isListedOn,
  parseSearchText,
  type RecipeDocument,
  type RecipeFilters,
  type SearchPage,
  type SearchScope,
  searchColumnsOf,
} from '@tanoor/core/recipes';
import { type FreshDb, freshDb, testDatabaseUrl } from '../testing/fresh-db';
import { addToCollection, insertNamed, setFavourite, setLabels } from './organisation';
import { insertRecipe } from './recipes';
import { searchRecipes } from './search';

const item = (name: string, alt: string[] = []): RecipeDocument['recipeIngredient'][number]['items'][number] => ({
  id: crypto.randomUUID(),
  name,
  quantity: null,
  unitText: null,
  preparation: null,
  optional: false,
  alternatives: alt.map((n) => ({ name: n, quantity: null, unitText: null, preparation: null })),
});

const doc = (over: Partial<RecipeDocument> = {}): RecipeDocument => ({
  name: 'Soup',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [],
  recipeInstructions: [],
  recipeYield: null,
  prepTime: null,
  cookTime: null,
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: [],
  allergens: [],
  difficulty: null,
  notes: null,
  citation: null,
  additionalProperty: [],
  ...over,
});

const none: RecipeFilters = { terms: [], ingredients: [], diet: [], allergenFree: [] };
const page = (over: Partial<SearchPage> = {}): SearchPage => ({ limit: 24, offset: 0, sort: 'newest', ...over });

describe.skipIf(!testDatabaseUrl)('recipe search', () => {
  let t: FreshDb;
  const ids: Record<string, string> = {};
  const search = async (
    scope: SearchScope,
    f: Partial<RecipeFilters> = {},
    p: Partial<SearchPage> = {},
  ): Promise<string[]> => (await searchRecipes(t.db)(scope, { ...none, ...f }, page(p))).rows.map((r) => r.name);
  const ann: SearchScope = { kind: 'library', userId: 'ann' };
  const explore: SearchScope = { kind: 'explore', viewerId: null, show: 'everyone' };
  const text = (s: string): Partial<RecipeFilters> => ({ terms: parseSearchText(s) });

  async function add(
    key: string,
    owner: string,
    visibility: string,
    d: Partial<RecipeDocument>,
    published?: string,
  ): Promise<void> {
    const full = doc({ name: key, ...d });
    const row = await insertRecipe(t.db, {
      id: crypto.randomUUID(),
      ownerUserId: owner,
      ...full,
      ...searchColumnsOf(full),
      visibility: visibility as 'private',
      datePublished: published ? new Date(published) : null,
    });
    ids[key] = row.id;
  }

  beforeAll(async () => {
    t = await freshDb();
    for (const id of ['ann', 'bob']) {
      await t.pool.query('insert into users (id, name, email) values ($1, $1, $1 || $2)', [id, '@example.com']);
    }
    await add('Lentil soup', 'ann', 'private', {
      description: 'Warming winter bowl',
      recipeIngredient: [{ name: null, items: [item('red lentils', ['green lentils']), item('cumin')] }],
      prepTime: 'PT10M',
      cookTime: 'PT20M',
      difficulty: 'easy',
      recipeCuisine: 'Turkish',
      suitableForDiet: ['VeganDiet'],
      allergens: ['celery'],
    });
    await add(
      'Pancakes',
      'ann',
      'public',
      {
        recipeIngredient: [{ name: null, items: [item('milk'), item('flour')] }],
        totalTime: 'PT1H',
        difficulty: 'medium',
        allergens: ['milk'],
      },
      '2026-01-02',
    );
    await add('Secret stew', 'bob', 'private', { recipeIngredient: [{ name: null, items: [item('lentils')] }] });
    await add('Hidden lentil dal', 'bob', 'unlisted', { recipeIngredient: [{ name: null, items: [item('lentils')] }] });
    await add(
      'Public lentil dal',
      'bob',
      'public',
      { recipeIngredient: [{ name: null, items: [item('lentils')] }], recipeCuisine: 'Indian' },
      '2026-01-05',
    );
    await add('Public salad', 'bob', 'public', { totalTime: 'PT5M', suitableForDiet: ['VeganDiet'] }, '2026-01-03');
  });
  afterAll(() => t.drop());

  test('the library lists the owner own recipes only, whatever their visibility', async () => {
    expect((await search(ann)).sort()).toEqual(['Lentil soup', 'Pancakes']);
  });

  test('Explore lists Public recipes only, never Unlisted or Private', async () => {
    expect(await search(explore)).toEqual(['Public lentil dal', 'Public salad', 'Pancakes']);
    // Not through text or ingredient search either.
    expect(await search(explore, text('lentil'))).toEqual(['Public lentil dal']);
    expect(await search(explore, { ingredients: ['lentils'] })).toEqual(['Public lentil dal']);
  });

  test('text matches the name, description and ingredients, by prefix', async () => {
    expect(await search(ann, text('lentil'))).toEqual(['Lentil soup']);
    expect(await search(ann, text('warm'))).toEqual(['Lentil soup']);
    expect(await search(ann, text('cum'))).toEqual(['Lentil soup']);
    expect(await search(ann, text('lentil flour'))).toEqual([]);
  });

  test('hostile text is inert', async () => {
    for (const s of ["'; drop table recipes; --", 'a:* | !b', '\\', '%', '"unterminated', '(((']) {
      await search(ann, text(s));
    }
    expect((await t.pool.query('select count(*)::int as n from recipes')).rows[0].n).toBeGreaterThan(5);
  });

  test('ingredient filter needs every term, treats wildcards literally', async () => {
    expect(await search(ann, { ingredients: ['lentil', 'cumin'] })).toEqual(['Lentil soup']);
    expect(await search(ann, { ingredients: ['lentil', 'flour'] })).toEqual([]);
    expect(await search(ann, { ingredients: ['%'] })).toEqual([]);
    expect(await search(ann, { ingredients: ['green lentils'] })).toEqual(['Lentil soup']);
  });

  test('time, difficulty, cuisine, diet and allergen filters', async () => {
    expect(await search(ann, { maxMinutes: 30 })).toEqual(['Lentil soup']);
    expect((await search(ann, { maxMinutes: 60 })).sort()).toEqual(['Lentil soup', 'Pancakes']);
    expect(await search(ann, { difficulty: 'medium' })).toEqual(['Pancakes']);
    expect(await search(ann, { cuisine: 'turkish' })).toEqual(['Lentil soup']);
    expect(await search(ann, { diet: ['VeganDiet'] })).toEqual(['Lentil soup']);
    expect(await search(ann, { allergenFree: ['milk'] })).toEqual(['Lentil soup']);
    expect(await search(explore, { diet: ['VeganDiet'], maxMinutes: 10 })).toEqual(['Public salad']);
  });

  test('the library also matches the owner own tags, Explore never does', async () => {
    const tag = await insertNamed(t.db, 'tags', 'ann', 'weeknight');
    await setLabels(t.db, ids.Pancakes as string, null, [tag.id]);
    expect(await search(ann, text('weeknight'))).toEqual(['Pancakes']);
    expect(await search(ann, { ...text('pancakes weeknight') })).toEqual(['Pancakes']);
    expect(await search(explore, text('weeknight'))).toEqual([]);
    expect(await search(ann, { tagId: tag.id })).toEqual(['Pancakes']);
    // Someone else's tag id filters nothing of ours.
    expect(await search({ kind: 'library', userId: 'bob' }, { tagId: tag.id })).toEqual([]);
  });

  test('favourites, categories and collections', async () => {
    const cat = await insertNamed(t.db, 'categories', 'ann', 'Dinner');
    await setLabels(t.db, ids['Lentil soup'] as string, cat.id, []);
    expect(await search(ann, { categoryId: cat.id })).toEqual(['Lentil soup']);
    await setFavourite(t.db, 'ann', ids['Public salad'] as string, true);
    await setFavourite(t.db, 'bob', ids['Public salad'] as string, true);
    expect(await search(ann, { favourite: true })).toEqual(['Public salad']);
    const withCounts = (
      await searchRecipes(t.db)({ kind: 'explore', viewerId: 'ann', show: 'everyone' }, none, page())
    ).rows.find((r) => r.name === 'Public salad');
    expect(withCounts).toMatchObject({ favouriteCount: 2, isFavourite: true });
    // A collection holds recipes the user can read, owned or not.
    const col = await insertNamed(t.db, 'collections', 'ann', 'Saved');
    const scope: SearchScope = { kind: 'collection', userId: 'ann', collectionId: col.id };
    for (const k of ['Public salad', 'Hidden lentil dal', 'Secret stew'])
      await addToCollection(t.db, col.id, ids[k] as string);
    expect((await search(scope)).sort()).toEqual(['Hidden lentil dal', 'Public salad']);
    // Someone else's collection id shows nothing.
    expect(await search({ kind: 'collection', userId: 'bob', collectionId: col.id })).toEqual([]);
  });

  test('Explore sorts: newest by published date, updated, favourited, adapted', async () => {
    expect((await search(explore, {}, { sort: 'newest' })).slice(0, 3)).toEqual([
      'Public lentil dal',
      'Public salad',
      'Pancakes',
    ]);
    // Newest follows datePublished, not creation or later edits.
    await t.pool.query(`update recipes set date_modified = now() + interval '1 day' where name = 'Pancakes'`);
    expect((await search(explore, {}, { sort: 'newest' }))[0]).toBe('Public lentil dal');
    expect((await search(explore, {}, { sort: 'updated' }))[0]).toBe('Pancakes');
    expect((await search(explore, {}, { sort: 'favourited' }))[0]).toBe('Public salad');
    await insertRecipe(t.db, {
      id: crypto.randomUUID(),
      ownerUserId: 'bob',
      ...doc({ name: 'Adaptation' }),
      parentRecipeId: ids.Pancakes as string,
    });
    await insertRecipe(t.db, {
      id: crypto.randomUUID(),
      ownerUserId: 'bob',
      ...doc({ name: 'Adaptation 2' }),
      parentRecipeId: ids.Pancakes as string,
    });
    expect((await search(explore, {}, { sort: 'adapted' }))[0]).toBe('Pancakes');
  });

  test('paging is stable and reports the next offset', async () => {
    const first = await searchRecipes(t.db)(explore, none, page({ limit: 2 }));
    expect(first.nextOffset).toBe(2);
    const second = await searchRecipes(t.db)(explore, none, page({ limit: 2, offset: 2 }));
    expect(new Set([...first.rows, ...second.rows].map((r) => r.id)).size).toBe(first.rows.length + second.rows.length);
    expect((await searchRecipes(t.db)(explore, none, page({ limit: 50 }))).nextOffset).toBeNull();
  });

  test('both scopes agree with core isListedOn for every visibility, owner and stranger', async () => {
    for (const visibility of VISIBILITIES) {
      for (const [owner, viewer] of [
        ['ann', 'ann'],
        ['ann', 'bob'],
        ['ann', null],
      ] as const) {
        const key = `parity ${visibility} ${owner}`;
        if (!ids[key]) await add(key, owner, visibility, {}, '2026-02-01');
        const shared = { ownerUserId: owner, visibility };
        const inLibrary = viewer ? (await search({ kind: 'library', userId: viewer })).includes(key) : false;
        const inExplore = (await search({ kind: 'explore', viewerId: viewer, show: 'everyone' })).includes(key);
        expect(inLibrary).toBe(isListedOn(shared, 'library', viewer));
        expect(inExplore).toBe(isListedOn(shared, 'explore', viewer));
      }
    }
  });
});
