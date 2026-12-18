import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import type { RecipeDocument } from '@tanoor/core/recipes';
import { searchColumnsOf } from '@tanoor/core/recipes';
import { type FreshDb, freshDb, testDatabaseUrl } from '../testing/fresh-db';
import {
  createReport,
  deleteRecipeAsAdmin,
  listModeration,
  recipeExists,
  resolveReports,
  setRecipeHidden,
  usageTotals,
} from './moderation';
import { insertRecipe } from './recipes';
import { searchRecipes } from './search';

const doc: RecipeDocument = {
  name: 'Soup',
  description: 'Warm',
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
};

describe.skipIf(!testDatabaseUrl)('moderation repo', () => {
  let t: FreshDb;
  const id = crypto.randomUUID();
  const report = (reporter: string, reason: 'spam' | 'other' = 'spam', note: string | null = null): Promise<void> =>
    createReport(t.db, { id: crypto.randomUUID(), recipeId: id, reporterUserId: reporter, reason, note });

  beforeAll(async () => {
    t = await freshDb();
    for (const u of ['ann', 'bob', 'cy'])
      await t.pool.query('insert into users (id, name, email) values ($1, $1, $1 || $2)', [u, '@example.com']);
    await insertRecipe(t.db, {
      id,
      ownerUserId: 'ann',
      ...doc,
      ...searchColumnsOf(doc),
      visibility: 'public',
      datePublished: new Date(),
    });
  });
  afterAll(() => t.drop());

  test('a person reports a recipe once; a repeat changes nothing', async () => {
    await report('bob', 'spam', 'ads');
    await report('bob', 'other', 'again');
    await report('cy', 'other');
    const [item] = await listModeration(t.db);
    expect(item?.openReports).toBe(2);
    expect(item?.reports.map((r) => r.reason).sort()).toEqual(['other', 'spam']);
    expect(item?.reports.find((r) => r.reason === 'spam')?.note).toBe('ads');
    // The reporter is never part of what the queue returns.
    expect(JSON.stringify(item)).not.toContain('bob');
  });

  test('hiding takes the recipe out of Explore and search for others but not for its owner', async () => {
    const explore = (): Promise<string[]> =>
      searchRecipes(t.db)(
        { kind: 'explore', viewerId: null, show: 'everyone' },
        { terms: [], ingredients: [], diet: [], allergenFree: [] },
        { limit: 24, offset: 0, sort: 'newest' },
      ).then((p) => p.rows.map((r) => r.name));
    const library = (): Promise<string[]> =>
      searchRecipes(t.db)(
        { kind: 'library', userId: 'ann' },
        { terms: [], ingredients: [], diet: [], allergenFree: [] },
        { limit: 24, offset: 0, sort: 'newest' },
      ).then((p) => p.rows.map((r) => r.name));
    expect(await explore()).toEqual(['Soup']);
    expect(await setRecipeHidden(t.db, id, true)).toBe(true);
    expect(await explore()).toEqual([]);
    expect(await library()).toEqual(['Soup']);
    // Hiding resolved its reports, and the recipe stays in the queue while it is hidden.
    const [item] = await listModeration(t.db);
    expect(item?.openReports).toBe(0);
    expect(item?.hiddenAt).toBeInstanceOf(Date);
    expect(await setRecipeHidden(t.db, id, false)).toBe(true);
    expect(await explore()).toEqual(['Soup']);
    expect(await listModeration(t.db)).toEqual([]);
  });

  test('dismissing resolves reports and leaves the queue', async () => {
    await t.pool.query('delete from recipe_reports');
    await report('bob');
    await resolveReports(t.db, id);
    expect(await listModeration(t.db)).toEqual([]);
  });

  test('unknown recipes are reported as missing', async () => {
    const other = crypto.randomUUID();
    expect(await setRecipeHidden(t.db, other, true)).toBe(false);
    expect(await deleteRecipeAsAdmin(t.db, other)).toBe(false);
    expect(await recipeExists(t.db, other)).toBe(false);
  });

  test('usage counts accounts and photo bytes', async () => {
    expect(await usageTotals(t.db)).toEqual({ users: 3, storageBytes: 0 });
  });

  test('removing a recipe deletes its reports too', async () => {
    await report('bob');
    expect(await deleteRecipeAsAdmin(t.db, id)).toBe(true);
    expect((await t.pool.query('select 1 from recipe_reports')).rowCount).toBe(0);
  });
});
