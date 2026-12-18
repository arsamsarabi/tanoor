// Explore's Show filter (Following, Hearted) and the Popular lately sort: who may see what, for every
// visibility and every kind of viewer. A feed must never reveal Unlisted, Private or a hidden recipe.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { VISIBILITIES } from '@tanoor/core/instance';
import {
  availableShows,
  EXPLORE_SHOW_NEEDS,
  EXPLORE_SHOWS,
  type ExploreShow,
  type RecipeFilters,
  type SearchPage,
} from '@tanoor/core/recipes';
import { type FreshDb, freshDb, testDatabaseUrl } from '../testing/fresh-db';
import { updateInstanceSettings } from './instance';
import { setFavourite } from './organisation';
import { insertRecipe } from './recipes';
import { searchRecipes } from './search';

const none: RecipeFilters = { terms: [], ingredients: [], diet: [], allergenFree: [] };
const page = (sort: SearchPage['sort'] = 'newest'): SearchPage => ({ limit: 50, offset: 0, sort });
const DAY = 86_400_000;

test('every Show value has a need row, and the UI offers what the viewer can use', () => {
  expect(Object.keys(EXPLORE_SHOW_NEEDS).sort()).toEqual([...EXPLORE_SHOWS].sort());
  expect(availableShows({ signedIn: false, social: true })).toEqual(['everyone']);
  expect(availableShows({ signedIn: true, social: false })).toEqual(['everyone', 'hearted']);
  expect(availableShows({ signedIn: true, social: true })).toEqual(['everyone', 'following', 'hearted']);
});

describe.skipIf(!testDatabaseUrl)('Explore Show and Popular lately', () => {
  let t: FreshDb;
  const ids: Record<string, string> = {};
  const list = async (
    viewerId: string | null,
    show: ExploreShow,
    sort: SearchPage['sort'] = 'newest',
    f: Partial<RecipeFilters> = {},
  ): Promise<string[]> =>
    (await searchRecipes(t.db)({ kind: 'explore', viewerId, show }, { ...none, ...f }, page(sort))).rows.map(
      (r) => r.name,
    );

  async function add(
    name: string,
    owner: string,
    visibility: string,
    published: string,
    hidden = false,
  ): Promise<void> {
    const row = await insertRecipe(t.db, {
      id: crypto.randomUUID(),
      ownerUserId: owner,
      name,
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
      suitableForDiet: ['VeganDiet'],
      allergens: [],
      difficulty: null,
      notes: null,
      citation: null,
      additionalProperty: [],
      ingredientText: '',
      totalMinutes: null,
      visibility: visibility as 'private',
      datePublished: new Date(published),
      ...(hidden ? { hiddenAt: new Date() } : {}),
    });
    ids[name] = row.id;
  }

  beforeAll(async () => {
    t = await freshDb();
    // owner o; f follows o; s a stranger; bf follows o but o blocked bf; bo follows o and blocked o.
    for (const id of ['o', 'f', 's', 'bf', 'bo', 'p']) {
      await t.pool.query('insert into users (id, name, email) values ($1, $1, $1 || $2)', [id, '@example.com']);
    }
    await updateInstanceSettings(t.db, { social: true });
    for (const id of ['f', 'bf', 'bo']) {
      await t.pool.query('insert into user_follows (user_id, follows_user_id) values ($1, $2)', [id, 'o']);
    }
    // Inserted directly: block() drops the follow, and the feed must hold even if one survived.
    await t.pool.query('insert into user_blocks (user_id, blocks_user_id) values ($1, $2), ($3, $4)', [
      'o',
      'bf',
      'bo',
      'o',
    ]);
    let day = 1;
    for (const v of VISIBILITIES) await add(`o ${v}`, 'o', v, `2026-03-0${day++}`);
    await add('o hidden public', 'o', 'public', '2026-03-09', true);
    await add('o hidden followers', 'o', 'followers', '2026-03-09', true);
    await add('p public', 'p', 'public', '2026-03-10');
    await add('p followers', 'p', 'followers', '2026-03-11');
  });
  afterAll(async () => t?.drop());

  test('Everyone is Public recipes only: today', async () => {
    expect(await list('f', 'everyone')).toEqual(['p public', 'o public']);
    expect(await list(null, 'everyone')).toEqual(['p public', 'o public']);
  });

  test('Following: Public and Followers of followed cooks, never Unlisted, Private or hidden', async () => {
    expect(await list('f', 'following')).toEqual(['o public', 'o followers']);
    // Matrix over the owner's visibilities: nothing but public and followers ever appears.
    for (const viewer of ['f', 's', 'bf', 'bo', 'o', null]) {
      for (const name of await list(viewer, 'following')) {
        expect(['o public', 'o followers']).toContain(name);
      }
    }
  });

  test('Following is empty for a stranger, a visitor, the owner, and either side of a block', async () => {
    for (const viewer of ['s', 'bf', 'bo', 'o', null]) expect(await list(viewer, 'following')).toEqual([]);
  });

  test('Following fails closed with social off, and Hearted does not need social', async () => {
    await setFavourite(t.db, 'f', ids['o public'] as string, true);
    await updateInstanceSettings(t.db, { social: false });
    expect(await list('f', 'following')).toEqual([]);
    expect(await list('f', 'hearted')).toEqual(['o public']);
    await updateInstanceSettings(t.db, { social: true });
    await setFavourite(t.db, 'f', ids['o public'] as string, false);
  });

  test('Hearted: only Public recipes the viewer hearted, and nothing for a visitor', async () => {
    for (const name of ['o public', 'o unlisted', 'o private', 'o followers', 'p public']) {
      await setFavourite(t.db, 's', ids[name] as string, true);
    }
    expect((await list('s', 'hearted')).sort()).toEqual(['o public', 'p public']);
    expect(await list('f', 'hearted')).toEqual([]);
    expect(await list(null, 'hearted')).toEqual([]);
    // A hidden recipe leaves the list even though it was hearted.
    await setFavourite(t.db, 's', ids['o hidden public'] as string, true);
    expect((await list('s', 'hearted')).sort()).toEqual(['o public', 'p public']);
  });

  test('Show combines with the filters and the sorts', async () => {
    expect(await list('f', 'following', 'newest', { diet: ['VeganDiet'] })).toEqual(['o public', 'o followers']);
    expect(await list('f', 'following', 'newest', { diet: ['HalalDiet'] })).toEqual([]);
    for (const sort of ['newest', 'updated', 'favourited', 'adapted', 'popular'] as const) {
      expect((await list('f', 'following', sort)).sort()).toEqual(['o followers', 'o public']);
    }
  });

  test('Popular lately counts hearts of the last 14 days, newest first on a tie', async () => {
    const hearts = async (name: string, who: string, daysAgo: number): Promise<void> => {
      await t.pool.query(
        'insert into recipe_favourites (user_id, recipe_id, date_created) values ($1, $2, $3) on conflict do nothing',
        [who, ids[name], new Date(Date.now() - daysAgo * DAY)],
      );
    };
    await t.pool.query('delete from recipe_favourites');
    // Old public: three hearts but all older than 14 days. p public: one recent. o public: two recent.
    for (const who of ['f', 's', 'bf']) await hearts('o followers', who, 20);
    await hearts('p public', 'f', 1);
    await hearts('o public', 'f', 2);
    await hearts('o public', 's', 13);
    await hearts('o public', 'bf', 15);
    expect((await list('f', 'everyone', 'popular')).slice(0, 2)).toEqual(['o public', 'p public']);
    expect(await list('f', 'following', 'popular')).toEqual(['o public', 'o followers']);
    // No recent hearts at all: newest first.
    await t.pool.query('delete from recipe_favourites');
    expect(await list('f', 'everyone', 'popular')).toEqual(['p public', 'o public']);
  });
});
