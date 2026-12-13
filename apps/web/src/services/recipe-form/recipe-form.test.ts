import { expect, test } from 'bun:test';
import type { Schemas } from '@tanoor/api-client';
import en from '@/lib/i18n/locales/en.json';
import { draftToDocument, type FieldError } from './convert';
import {
  addAlternative,
  addItem,
  type IngredientDraft,
  moveItem,
  newIngredient,
  newRecipeDraft,
  newSection,
  newStep,
  type RecipeDraft,
  recipeDraftOf,
  removeItem,
  updateItem,
} from './draft';
import { tabOf } from './tabs';

const id = (): string => crypto.randomUUID();
const stored: Schemas['RecipeInput'] = {
  name: 'Pilau',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [
    {
      name: null,
      items: [
        {
          id: id(),
          name: 'rice',
          // A third has no exact text: formatQuantity rounds it, and re-parsing would change it.
          quantity: { value: 1 / 3 },
          unitText: 'cup',
          preparation: null,
          optional: false,
          alternatives: [
            { name: 'bulgur', quantity: { value: 0.123456, maxValue: 2 }, unitText: null, preparation: null },
          ],
        },
        {
          id: id(),
          name: 'salt',
          quantity: null,
          unitText: null,
          preparation: 'to taste',
          optional: true,
          alternatives: [],
        },
      ],
    },
  ],
  recipeInstructions: [{ name: 'Rice', itemListElement: [{ id: id(), text: 'Rinse the rice.', image: null }] }],
  recipeYield: { value: 2.5, unitText: 'servings' },
  prepTime: 'P1D',
  cookTime: 'PT90M',
  totalTime: null,
  recipeCuisine: 'Persian',
  suitableForDiet: ['VeganDiet'],
  allergens: [],
  difficulty: 'easy',
  notes: null,
  citation: null,
  additionalProperty: [{ name: 'Pot', value: 'Heavy' }],
};

const ok = (draft: RecipeDraft): Schemas['RecipeInput'] => {
  const r = draftToDocument(draft);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.document;
};
const errors = (draft: RecipeDraft): readonly FieldError[] => {
  const r = draftToDocument(draft);
  return r.ok ? [] : r.errors;
};
const firstIngredient = (d: RecipeDraft): IngredientDraft => d.ingredients[0]?.items[0] as IngredientDraft;

test('a new draft has one empty ingredient and one empty step', () => {
  const d = newRecipeDraft();
  expect(d.ingredients.map((s) => s.items.length)).toEqual([1]);
  expect(d.steps.map((s) => s.items.length)).toEqual([1]);
  expect(firstIngredient(d).name).toBe('');
});

test('recipe → draft → document with nothing touched gives back the stored document', () => {
  expect(ok(recipeDraftOf(stored))).toEqual(stored);
});

test('changed text is parsed; text put back as it was keeps the stored value', () => {
  const d = recipeDraftOf(stored);
  const rice = firstIngredient(d);
  const edited = {
    ...d,
    ingredients: updateItem(d.ingredients, rice.id, { quantity: { ...rice.quantity, text: '1 1/2' } }),
    prepTime: { ...d.prepTime, text: '90' },
  };
  const doc = ok(edited);
  expect(doc.recipeIngredient[0]?.items[0]?.quantity).toEqual({ value: 1.5 });
  expect(doc.prepTime).toBe('PT1H30M');
  const back = { ...edited, ingredients: updateItem(edited.ingredients, rice.id, { quantity: rice.quantity }) };
  expect(ok(back).recipeIngredient[0]?.items[0]?.quantity).toEqual({ value: 1 / 3 });
});

test('add, edit, move and remove keep ids stable; moves off either end are ignored', () => {
  const d = newRecipeDraft();
  const section = d.ingredients[0]?.key as string;
  const first = firstIngredient(d);
  const second = newIngredient();
  let list = addItem(d.ingredients, section, second);
  list = updateItem(list, first.id, { name: 'flour' });
  const ids = (l: typeof list): string[] => l.flatMap((s) => s.items.map((i) => i.id));
  expect(ids(list)).toEqual([first.id, second.id]);
  expect(ids(moveItem(list, first.id, -1))).toEqual([first.id, second.id]);
  expect(ids(moveItem(list, second.id, 1))).toEqual([first.id, second.id]);
  list = moveItem(list, second.id, -1);
  expect(ids(list)).toEqual([second.id, first.id]);
  expect(list[0]?.items[1]?.name).toBe('flour');
  expect(ids(removeItem(list, second.id))).toEqual([first.id]);
});

test('alternatives stop at five', () => {
  let item = newIngredient();
  for (let n = 0; n < 7; n++) item = addAlternative(item);
  expect(item.alternatives).toHaveLength(5);
});

test('a stored group with a name and no items round-trips', () => {
  const withEmpty = {
    ...stored,
    recipeInstructions: [...stored.recipeInstructions, { name: 'Serving', itemListElement: [] }],
  };
  expect(ok(recipeDraftOf(withEmpty))).toEqual(withEmpty);
});

test('blank lines and unnamed empty groups are dropped, and blank text becomes null', () => {
  const d = newRecipeDraft();
  const doc = ok({
    ...d,
    name: '  Toast ',
    description: '   ',
    ingredients: [...d.ingredients, newSection(newIngredient())],
    steps: [{ ...newSection(newStep()), name: '  ' }, newSection({ id: id(), text: ' Toast it. ', image: null })],
  });
  expect(doc.name).toBe('Toast');
  expect(doc.description).toBeNull();
  expect(doc.recipeIngredient).toEqual([]);
  expect(doc.recipeInstructions).toEqual([
    { name: null, itemListElement: [{ id: expect.any(String), text: 'Toast it.', image: null }] },
  ]);
  expect([doc.recipeYield, doc.prepTime, doc.totalTime]).toEqual([null, null, null]);
});

test('problems come back as field errors with i18n keys', () => {
  const d = newRecipeDraft();
  const item = { ...firstIngredient(d), name: 'eggs', quantity: { text: 'a few' } };
  const tooMany = Array.from({ length: 21 }, () => ({
    ...newSection(newStep()),
    items: [{ id: id(), text: 'Stir.', image: null }],
  }));
  const found = errors({
    ...d,
    ingredients: [{ ...newSection(item) }],
    steps: tooMany,
    prepTime: { text: '1h' },
    yieldValue: '4',
  });
  expect(found).toEqual([
    { field: 'name', key: 'recipes.editor.errors.nameRequired' },
    { field: 'recipeYield', key: 'recipes.editor.errors.yield' },
    { field: 'prepTime', key: 'recipes.editor.errors.duration' },
    { field: `recipeIngredient.${item.id}.quantity`, key: 'recipes.editor.errors.quantity' },
    { field: 'recipeInstructions', key: 'recipes.editor.errors.tooMany' },
  ]);
  const named = { ...newSection(newIngredient()), name: 'Sauce' };
  const dupes = errors({
    ...recipeDraftOf(stored),
    ingredients: [0, 1].map(() => ({ ...named, key: id(), items: [{ ...newIngredient(), name: 'salt' }] })),
  });
  expect(dupes).toEqual([{ field: 'recipeIngredient', key: 'recipes.editor.errors.duplicateLabel' }]);
  const keys = Object.keys(en.recipes.editor.errors).map((k) => `recipes.editor.errors.${k}`);
  expect([...found, ...dupes].every((e) => keys.includes(e.key))).toBe(true);
  expect(keys).toContain('recipes.editor.errors.duplicateId');
  expect(keys).toContain('recipes.editor.errors.ingredientName');
});

test('each field error maps to the editor tab that holds its field', () => {
  expect(tabOf('name')).toBe('basics');
  expect(tabOf('recipeYield')).toBe('basics');
  expect(tabOf('totalTime')).toBe('basics');
  expect(tabOf(`recipeIngredient.${id()}.quantity`)).toBe('ingredients');
  expect(tabOf(`recipeIngredient.${id()}.alternatives.0.name`)).toBe('ingredients');
  expect(tabOf('recipeIngredient')).toBe('ingredients');
  expect(tabOf('recipeInstructions')).toBe('method');
  expect(tabOf('additionalProperty')).toBe('details');
  expect(tabOf('notes')).toBe('details');
  expect(tabOf('gallery')).toBe('photos');
  expect(tabOf('image')).toBe('photos');
});

test('a shared recipe needs a cover; a Private one does not', () => {
  const noCover = { ...stored, image: null };
  const shared = draftToDocument(recipeDraftOf(noCover), true);
  expect(shared.ok ? [] : shared.errors).toEqual([{ field: 'image', key: 'recipes.editor.errors.coverRequired' }]);
  expect(draftToDocument(recipeDraftOf(noCover)).ok).toBe(true);
});
