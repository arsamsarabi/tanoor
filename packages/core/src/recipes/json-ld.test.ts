import { expect, test } from 'bun:test';
import type { RecipeDocument } from './document';
import { toSchemaOrgRecipe } from './json-ld';

const document: RecipeDocument = {
  name: 'Bread',
  description: 'Crusty',
  image: 'cover-1',
  gallery: [],
  recipeIngredient: [
    {
      name: 'Dough',
      items: [
        {
          id: 'i1',
          name: 'flour',
          quantity: { value: 500 },
          unitText: 'g',
          preparation: null,
          optional: false,
          alternatives: [],
        },
      ],
    },
    {
      name: null,
      items: [
        { id: 'i2', name: 'salt', quantity: null, unitText: null, preparation: null, optional: true, alternatives: [] },
      ],
    },
  ],
  recipeInstructions: [
    { name: 'Make', itemListElement: [{ id: 's1', text: 'Mix.', image: null }] },
    { name: null, itemListElement: [{ id: 's2', text: 'Bake.', image: null }] },
  ],
  recipeYield: { value: 8, unitText: 'slices' },
  prepTime: 'PT10M',
  cookTime: 'PT50M',
  totalTime: null,
  recipeCuisine: 'British',
  suitableForDiet: ['VeganDiet'],
  allergens: ['cereals_containing_gluten'],
  difficulty: 'easy',
  notes: 'Private note',
  citation: null,
  additionalProperty: [{ name: 'Oven', value: '220C' }],
};
const base = {
  document,
  imageUrls: ['https://example.com/m/cover-1'],
  author: 'Sam',
  isBasedOn: null,
  dateCreated: new Date('2026-01-01T00:00:00Z'),
  dateModified: new Date('2026-02-01T00:00:00Z'),
  datePublished: null,
};

// The schema.org Recipe (and inherited CreativeWork/Thing) properties this mapping may emit.
const SCHEMA_ORG = new Set([
  '@context',
  '@type',
  'name',
  'description',
  'image',
  'author',
  'recipeIngredient',
  'recipeInstructions',
  'recipeYield',
  'prepTime',
  'cookTime',
  'totalTime',
  'recipeCuisine',
  'suitableForDiet',
  'citation',
  'isBasedOn',
  'dateCreated',
  'dateModified',
  'datePublished',
]);

test('every key is a schema.org Recipe property, and extensions stay out', () => {
  const ld = toSchemaOrgRecipe({
    ...base,
    isBasedOn: 'https://example.com/recipes/r0',
    datePublished: new Date('2026-03-01T00:00:00Z'),
    document: { ...document, citation: 'A book' },
  });
  expect(Object.keys(ld).filter((k) => !SCHEMA_ORG.has(k))).toEqual([]);
  expect(ld['@type']).toBe('Recipe');
  expect(ld.suitableForDiet).toEqual(['https://schema.org/VeganDiet']);
  expect(ld.totalTime).toBe('PT1H');
  expect(ld.recipeIngredient).toEqual(['500 g flour', 'salt (optional)']);
  expect(ld.recipeYield).toBe('8 slices');
  expect(ld.datePublished).toBe('2026-03-01T00:00:00.000Z');
});

test("Google's required properties are present with a cover URL", () => {
  const ld = toSchemaOrgRecipe(base);
  expect(ld.name).toBe('Bread');
  expect(ld.image).toEqual(['https://example.com/m/cover-1']);
});

test('named step groups become HowToSections, unnamed steps stay flat', () => {
  expect(toSchemaOrgRecipe(base).recipeInstructions).toEqual([
    { '@type': 'HowToSection', name: 'Make', itemListElement: [{ '@type': 'HowToStep', text: 'Mix.' }] },
    { '@type': 'HowToStep', text: 'Bake.' },
  ]);
});

test('an adaptation links its original by URL', () => {
  expect(toSchemaOrgRecipe({ ...base, isBasedOn: 'https://example.com/recipes/r0' }).isBasedOn).toBe(
    'https://example.com/recipes/r0',
  );
});

test('missing fields are left out', () => {
  const ld = toSchemaOrgRecipe({
    ...base,
    imageUrls: [],
    author: null,
    document: {
      ...document,
      description: null,
      recipeYield: null,
      prepTime: null,
      cookTime: null,
      recipeCuisine: null,
      suitableForDiet: [],
    },
  });
  for (const k of [
    'image',
    'author',
    'description',
    'recipeYield',
    'prepTime',
    'cookTime',
    'totalTime',
    'recipeCuisine',
    'suitableForDiet',
    'isBasedOn',
    'citation',
    'datePublished',
  ])
    expect(k in ld).toBe(false);
});

test('image lists the cover first, then the gallery', () => {
  const ld = toSchemaOrgRecipe({ ...base, imageUrls: ['https://example.com/c', 'https://example.com/g1'] });
  expect(ld.image).toEqual(['https://example.com/c', 'https://example.com/g1']);
});
