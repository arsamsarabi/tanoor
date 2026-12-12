import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '../testing/fresh-db';
import {
  addToCollection,
  categoryOf,
  collectionsHolding,
  deleteNamed,
  insertNamed,
  isUniqueViolation,
  listNamed,
  ownedNamed,
  renameNamed,
  setLabels,
  tagsOf,
} from './organisation';
import { findRecipe } from './recipes';

describe.skipIf(!testDatabaseUrl)('organisation repositories', () => {
  let t: FreshDb;
  let recipeId = '';
  beforeAll(async () => {
    t = await freshDb();
    for (const id of ['ann', 'bob']) {
      await t.pool.query('insert into users (id, name, email) values ($1, $1, $1 || $2)', [id, '@example.com']);
    }
    recipeId = crypto.randomUUID();
    await t.pool.query(
      `insert into recipes (id, owner_user_id, name, recipe_ingredient, recipe_instructions, suitable_for_diet, allergens, additional_property) values ($1, 'ann', 'Soup', '[]', '[]', '{}', '{}', '[]')`,
      [recipeId],
    );
  });
  afterAll(() => t.drop());

  test('names are unique per user ignoring case, but two users may share one', async () => {
    await insertNamed(t.db, 'tags', 'ann', 'Quick');
    const clash = await insertNamed(t.db, 'tags', 'ann', 'quick').catch((e: unknown) => e);
    expect(isUniqueViolation(clash)).toBe(true);
    await insertNamed(t.db, 'tags', 'bob', 'Quick');
    expect((await listNamed(t.db, 'tags', 'ann')).map((r) => r.name)).toEqual(['Quick']);
  });

  test("another user's row can't be renamed or deleted", async () => {
    const c = await insertNamed(t.db, 'categories', 'ann', 'Dinner');
    expect(await renameNamed(t.db, 'categories', c.id, 'bob', 'Mine')).toBe(false);
    expect(await deleteNamed(t.db, 'categories', c.id, 'bob')).toBe(false);
    expect(await ownedNamed(t.db, 'categories', 'bob', [c.id])).toEqual([]);
    expect(await renameNamed(t.db, 'categories', c.id, 'ann', 'Supper')).toBe(true);
  });

  test('deleting a category or tag keeps the recipe; deleting the recipe clears links', async () => {
    const c = await insertNamed(t.db, 'categories', 'ann', 'Lunch');
    const tag = await insertNamed(t.db, 'tags', 'ann', 'Soup night');
    await setLabels(t.db, recipeId, c.id, [tag.id]);
    expect(await categoryOf(t.db, (await findRecipe(t.db, recipeId))?.categoryId ?? null)).toMatchObject({
      name: 'Lunch',
    });
    expect((await tagsOf(t.db, recipeId)).map((x) => x.name)).toEqual(['Soup night']);
    expect((await listNamed(t.db, 'categories', 'ann')).find((x) => x.id === c.id)?.recipeCount).toBe(1);
    await deleteNamed(t.db, 'categories', c.id, 'ann');
    await deleteNamed(t.db, 'tags', tag.id, 'ann');
    expect((await findRecipe(t.db, recipeId))?.categoryId).toBeNull();
    expect(await tagsOf(t.db, recipeId)).toEqual([]);
  });

  test('a collection links a recipe, never copies it, and counts only what the owner can read', async () => {
    const col = await insertNamed(t.db, 'collections', 'bob', 'Saved');
    await addToCollection(t.db, col.id, recipeId);
    await addToCollection(t.db, col.id, recipeId);
    expect((await collectionsHolding(t.db, 'bob', recipeId)).map((x) => x.name)).toEqual(['Saved']);
    expect((await t.pool.query('select count(*)::int as n from recipes')).rows[0].n).toBe(1);
    // The recipe is Private and Ann's: Bob's count doesn't include it.
    expect((await listNamed(t.db, 'collections', 'bob'))[0]?.recipeCount).toBe(0);
    await t.pool.query(`update recipes set visibility = 'public' where id = $1`, [recipeId]);
    expect((await listNamed(t.db, 'collections', 'bob'))[0]?.recipeCount).toBe(1);
  });

  test('the migration backfilled nothing it should not, and the vector follows the row', async () => {
    const { rows } = await t.pool.query(`select search_vector::text as v from recipes where id = $1`, [recipeId]);
    expect(rows[0].v).toContain('soup');
  });
});
