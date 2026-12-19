import { describe, expect, test } from 'bun:test';
import { type CookbookOptions, type CookbookRecipe, cookbookDefinition, printable, renderCookbook } from './layout';

const options: CookbookOptions = {
  title: 'Winter cookbook',
  compiledBy: 'Ann',
  date: new Date('2026-12-19T00:00:00Z'),
  pageSize: 'A4',
  notes: true,
};

const recipe = (name: string, over: Partial<CookbookRecipe['document']> = {}): CookbookRecipe => ({
  document: {
    name,
    description: 'Warm and filling.',
    image: null,
    gallery: [],
    recipeIngredient: [
      {
        name: null,
        items: [
          {
            id: 'i1',
            name: 'lentils',
            quantity: { value: 1.5 },
            unitText: 'cups',
            preparation: 'rinsed',
            optional: false,
            alternatives: [],
          },
        ],
      },
    ],
    recipeInstructions: [{ name: null, itemListElement: [{ id: 's1', text: 'Simmer.', image: null }] }],
    recipeYield: { value: 4, unitText: 'servings' },
    prepTime: 'PT10M',
    cookTime: 'PT1H20M',
    totalTime: null,
    recipeCuisine: null,
    suitableForDiet: ['VeganDiet'],
    allergens: [],
    difficulty: 'easy',
    notes: 'Freezes well.',
    citation: null,
    additionalProperty: [],
    ...over,
  },
  author: 'Ann',
  isBasedOnUrl: null,
  cookingNote: null,
  photo: null,
});

describe('printable', () => {
  test('keeps Latin accents and prints a script the font lacks as ?', () => {
    expect(printable('Crème brûlée, jalapeño, Łódź, ½ cup')).toBe('Crème brûlée, jalapeño, Łódź, ½ cup');
    expect(printable('スープ')).toBe('???');
    expect(printable('a\tb\nc')).toBe('a b\nc');
  });
});

describe('cookbook layout', () => {
  test('renders a PDF whose metadata names every recipe', async () => {
    const pdf = await renderCookbook([recipe('Lentil soup'), recipe('Flatbread')], options);
    const head = new TextDecoder('latin1').decode(pdf);
    expect(head.startsWith('%PDF')).toBe(true);
    expect(head).toContain('Lentil soup, Flatbread');
  });

  test('one titled section per recipe, listed in the table of contents', () => {
    const def = cookbookDefinition([recipe('A'), recipe('B')], options) as { content: Record<string, unknown>[] };
    const titles = def.content.filter((c) => c.tocItem === true).map((c) => c.text);
    expect(titles).toEqual(['A', 'B']);
    expect(def.content.some((c) => 'toc' in c)).toBe(true);
  });

  test('leaves notes out when asked and shows only web links as links', () => {
    const r = { ...recipe('A'), isBasedOnUrl: 'javascript:alert(1)' };
    const text = JSON.stringify(cookbookDefinition([r], { ...options, notes: false }));
    expect(text).not.toContain('Freezes well');
    expect(text).not.toContain('javascript:');
  });

  test('an empty ingredient list and no steps still render', async () => {
    const pdf = await renderCookbook(
      [recipe('Bare', { recipeIngredient: [], recipeInstructions: [], recipeYield: null })],
      options,
    );
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
