// schema.org RestrictedDiet, minus the four health claims (DiabeticDiet, LowCalorieDiet, LowFatDiet,
// LowSaltDiet) that Tanoor will not let an author assert.
export const RESTRICTED_DIETS = [
  'GlutenFreeDiet',
  'HalalDiet',
  'HinduDiet',
  'KosherDiet',
  'LowLactoseDiet',
  'VeganDiet',
  'VegetarianDiet',
] as const;
export type RestrictedDiet = (typeof RESTRICTED_DIETS)[number];

// Extension: schema.org has no allergen term on Recipe. The 14 allergens UK and EU food law requires.
export const ALLERGENS = [
  'celery',
  'cereals_containing_gluten',
  'crustaceans',
  'eggs',
  'fish',
  'lupin',
  'milk',
  'molluscs',
  'mustard',
  'tree_nuts',
  'peanuts',
  'sesame',
  'soya',
  'sulphites',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

// Extension: schema.org has no difficulty term on Recipe.
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

// One set of bounds for the API schemas and the web inputs.
export const RECIPE_LIMITS = {
  name: 200,
  ingredients: 200,
  steps: 100,
  sections: 20,
  alternatives: 5,
  additionalProperties: 20,
  gallery: 12,
  longText: 5000,
} as const;

/** The longest cooking note, in characters. */
export const COOKING_NOTE_MAX = 10_000;
