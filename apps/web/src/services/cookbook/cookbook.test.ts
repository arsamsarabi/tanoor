import { expect, test } from 'bun:test';
import { COOKBOOK_MAX_RECIPES, type CookbookRequest, canMakeCookbook, cookbookUrl } from './cookbook';

const base: CookbookRequest = {
  source: { kind: 'library' },
  title: ' My book ',
  photos: true,
  notes: false,
  size: 'A4',
};

test('the URL carries the options and repeats recipe for each pick', () => {
  const url = new URL(cookbookUrl({ ...base, source: { kind: 'recipes', ids: ['a', 'b'] } }), 'http://x');
  expect(url.pathname).toBe('/api/me/cookbook');
  expect(url.searchParams.getAll('recipe')).toEqual(['a', 'b']);
  expect([url.searchParams.get('title'), url.searchParams.get('notes'), url.searchParams.get('photos')]).toEqual([
    'My book',
    'false',
    'true',
  ]);
});

test('a collection sends its id, the library sends neither', () => {
  const col = new URL(cookbookUrl({ ...base, source: { kind: 'collection', collectionId: 'c1' } }), 'http://x');
  expect(col.searchParams.get('collection')).toBe('c1');
  const lib = new URL(cookbookUrl(base), 'http://x');
  expect([lib.searchParams.has('collection'), lib.searchParams.has('recipe')]).toEqual([false, false]);
});

test('can be made only with a title and a usable choice', () => {
  expect(canMakeCookbook(base)).toBe(true);
  expect(canMakeCookbook({ ...base, title: '  ' })).toBe(false);
  expect(canMakeCookbook({ ...base, source: { kind: 'collection', collectionId: '' } })).toBe(false);
  expect(canMakeCookbook({ ...base, source: { kind: 'recipes', ids: [] } })).toBe(false);
  const tooMany = Array.from({ length: COOKBOOK_MAX_RECIPES + 1 }, (_, i) => String(i));
  expect(canMakeCookbook({ ...base, source: { kind: 'recipes', ids: tooMany } })).toBe(false);
});
