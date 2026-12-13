import { expect, test } from 'bun:test';
import {
  changedFields,
  documentProblems,
  type IngredientItem,
  ingredientText,
  keepPhotos,
  mediaIdsOf,
  type RecipeDocument,
  toSnapshot,
  withPhotoFields,
} from './document';
import { RECIPE_LIMITS } from './vocabulary';

const item = (id: string, over: Partial<IngredientItem> = {}): IngredientItem => ({
  id,
  name: 'flour',
  quantity: null,
  unitText: null,
  preparation: null,
  optional: false,
  alternatives: [],
  ...over,
});

const doc = (over: Partial<RecipeDocument> = {}): RecipeDocument => ({
  name: 'Bread',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [{ name: null, items: [item('i1')] }],
  recipeInstructions: [{ name: null, itemListElement: [{ id: 's1', text: 'Bake.', image: null }] }],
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

test('identical documents change nothing, whatever the key order', () => {
  const a = doc({ recipeYield: { value: 4, unitText: 'servings' } });
  const b = JSON.parse(JSON.stringify(a)) as RecipeDocument;
  const reordered = Object.fromEntries(Object.entries(b).reverse()) as unknown as RecipeDocument;
  expect(changedFields(a, reordered)).toEqual([]);
});

test('changedFields names each top-level field that differs, deep in lists too', () => {
  const a = doc();
  const b = doc({
    name: 'Sourdough',
    recipeIngredient: [{ name: null, items: [item('i1', { quantity: { value: 2 } })] }],
    allergens: ['eggs'],
  });
  expect(changedFields(a, b).sort()).toEqual(['allergens', 'name', 'recipeIngredient']);
});

test('changedFields ignores keys that are not document fields', () => {
  const row = (version: number): RecipeDocument => ({ ...doc(), version }) as RecipeDocument;
  expect(changedFields(row(1), row(2))).toEqual([]);
});

test('an absent optional key equals undefined', () => {
  const a = doc({ recipeIngredient: [{ name: null, items: [item('i1', { quantity: { value: 1 } })] }] });
  const b = doc({
    recipeIngredient: [{ name: null, items: [item('i1', { quantity: { value: 1, maxValue: undefined } })] }],
  });
  expect(changedFields(a, b)).toEqual([]);
});

test('ingredientText renders one line with alternatives and the optional flag', () => {
  const line = item('i1', {
    name: 'butter',
    quantity: { value: 1.5 },
    unitText: 'tbsp',
    preparation: 'melted',
    optional: true,
    alternatives: [{ name: 'oil', quantity: { value: 2, maxValue: 3 }, unitText: 'tbsp', preparation: null }],
  });
  expect(ingredientText(line)).toBe('1½ tbsp butter, melted or 2–3 tbsp oil (optional)');
  expect(ingredientText(item('i2', { name: 'salt' }))).toBe('salt');
});

test('documentProblems finds duplicate ids, too many lines and duplicate labels', () => {
  expect(documentProblems(doc())).toEqual([]);
  const dupIds = doc({
    recipeIngredient: [{ name: null, items: [item('x'), item('x')] }],
    recipeInstructions: [
      {
        name: null,
        itemListElement: [
          { id: 'y', text: 'a', image: null },
          { id: 'y', text: 'b', image: null },
        ],
      },
    ],
  });
  expect(documentProblems(dupIds)).toEqual([
    { field: 'recipeIngredient', code: 'duplicate_id' },
    { field: 'recipeInstructions', code: 'duplicate_id' },
  ]);
  const many = doc({
    recipeIngredient: [
      { name: null, items: Array.from({ length: RECIPE_LIMITS.ingredients + 1 }, (_, i) => item(`i${i}`)) },
    ],
  });
  expect(documentProblems(many).map((p) => p.code)).toEqual(['too_many']);
  const labels = doc({
    recipeIngredient: [
      { name: 'Dough', items: [item('a')] },
      { name: 'dough', items: [item('b')] },
    ],
    additionalProperty: [
      { name: 'Oven', value: '1' },
      { name: 'Oven', value: '2' },
    ],
  });
  expect(documentProblems(labels).map((p) => p.code)).toEqual(['duplicate_label', 'duplicate_label']);
});

test('a snapshot carries a schema version beside the document', () => {
  expect(toSnapshot(doc())).toEqual({ schemaVersion: 2, document: doc() });
});

test('mediaIdsOf returns the cover, step and gallery photos, each once', () => {
  const d = doc({
    image: 'c',
    gallery: ['g1', 'c'],
    recipeInstructions: [
      {
        name: null,
        itemListElement: [
          { id: 's1', text: 'a', image: 's' },
          { id: 's2', text: 'b', image: null },
        ],
      },
    ],
  });
  expect(mediaIdsOf(d)).toEqual(['c', 's', 'g1']);
  expect(mediaIdsOf(doc())).toEqual([]);
});

test('a version-1 document reads with no step photos and an empty gallery', () => {
  const { gallery, ...old } = doc();
  const v1 = {
    ...old,
    recipeInstructions: [{ name: null, itemListElement: [{ id: 's1', text: 'Bake.' }] }],
  } as unknown as RecipeDocument;
  const read = withPhotoFields(v1);
  expect(read.gallery).toEqual([]);
  expect(read.recipeInstructions[0]?.itemListElement[0]?.image).toBeNull();
  expect(changedFields(read, doc())).toEqual([]);
});

test('changing a step photo names recipeInstructions', () => {
  const before = doc();
  const after = structuredClone(before);
  const step = after.recipeInstructions[0]?.itemListElement[0];
  if (step) step.image = 'p';
  expect(changedFields(before, after)).toEqual(['recipeInstructions']);
});

test('a gallery over the limit or with a repeated photo is a problem', () => {
  const many = Array.from({ length: RECIPE_LIMITS.gallery + 1 }, (_, i) => `g${i}`);
  expect(documentProblems(doc({ gallery: many }))).toEqual([{ field: 'gallery', code: 'too_many' }]);
  expect(documentProblems(doc({ gallery: ['g', 'g'] }))).toEqual([{ field: 'gallery', code: 'duplicate_id' }]);
});

test('keepPhotos blanks every photo that is not listed and keeps the rest', () => {
  const d = doc({
    image: 'gone',
    gallery: ['g1', 'gone'],
    recipeInstructions: [
      {
        name: null,
        itemListElement: [
          { id: 's1', text: 'Bake.', image: 'gone' },
          { id: 's2', text: 'Rest.', image: 's' },
        ],
      },
    ],
  });
  const kept = keepPhotos(d, ['g1', 's']);
  expect(mediaIdsOf(kept)).toEqual(['s', 'g1']);
  expect(kept.image).toBeNull();
  expect(kept.recipeInstructions[0]?.itemListElement.map((x) => x.text)).toEqual(['Bake.', 'Rest.']);
  expect(changedFields(d, keepPhotos(d, ['gone', 'g1', 's']))).toEqual([]);
});
