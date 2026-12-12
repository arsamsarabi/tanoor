import { expect, test } from 'bun:test';
import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router';
import { collectionSearchSchema, exploreSearchSchema, librarySearchSchema, type RecipeFilters } from '@/schemas';
import { cleanFilters, filterChips, filterCount, hasFilters, removeFilter, toApiQuery } from './recipe-search';

const CAT = '0b6f3a52-6f1e-4c55-9d43-2f0d1f6f9a10';
const full: RecipeFilters = {
  q: 'dal',
  ingredient: ['lentils', 'rice'],
  maxMinutes: 30,
  difficulty: 'easy',
  cuisine: 'Indian',
  diet: ['VeganDiet'],
  allergenFree: ['peanuts'],
  category: CAT,
  favourite: true,
};

test('filters survive the trip through the URL and the schema', () => {
  const url = defaultStringifySearch(cleanFilters(full));
  expect(librarySearchSchema.parse(defaultParseSearch(url))).toEqual(full);
});

test('a numeric search text comes back as text, and bad values are dropped', () => {
  const parsed = librarySearchSchema.parse(
    defaultParseSearch('?q=123&maxMinutes=abc&difficulty=extreme&category=nope&favourite=true'),
  );
  expect(parsed).toEqual({ q: '123', favourite: true });
});

test('explore takes a sort and ignores the library-only filters', () => {
  expect(exploreSearchSchema.parse({ sort: 'adapted', category: CAT, favourite: true })).toEqual({ sort: 'adapted' });
  expect(exploreSearchSchema.parse({ sort: 'best' })).toEqual({});
});

test('chips list one per value, and removing one leaves the rest', () => {
  const chips = filterChips(full);
  expect(chips.map((c) => c.key + (c.value ?? ''))).toEqual([
    'maxMinutes',
    'difficulty',
    'cuisine',
    'category',
    'favourite',
    'ingredientlentils',
    'ingredientrice',
    'dietVeganDiet',
    'allergenFreepeanuts',
  ]);
  expect(filterCount(full)).toBe(chips.length);
  const rest = removeFilter(full, { key: 'ingredient', value: 'lentils' });
  expect(rest.ingredient).toEqual(['rice']);
  expect(removeFilter(rest, { key: 'ingredient', value: 'rice' }).ingredient).toBeUndefined();
  expect(removeFilter(full, { key: 'maxMinutes' }).maxMinutes).toBeUndefined();
});

test('the API query repeats lists and sends favourite as text; empties are left out', () => {
  expect(toApiQuery({ ...full, cuisine: undefined, diet: [] })).toMatchObject({
    ingredient: ['lentils', 'rice'],
    favourite: 'true',
  });
  expect('diet' in toApiQuery({ diet: [] })).toBe(false);
  expect(hasFilters({})).toBe(false);
  expect(hasFilters({ q: 'x' })).toBe(true);
});

test('a single list value in a link is a one-entry list', () => {
  const parsed = librarySearchSchema.parse(defaultParseSearch('?diet=VeganDiet&ingredient=rice&allergenFree=peanuts'));
  expect(parsed).toEqual({ diet: ['VeganDiet'], ingredient: ['rice'], allergenFree: ['peanuts'] });
});

test('a collection takes the shared filters and drops the library-only ones', () => {
  expect(collectionSearchSchema.parse({ q: 'dal', category: CAT, tag: CAT, favourite: true })).toEqual({ q: 'dal' });
});
