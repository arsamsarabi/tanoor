import { describe, expect, test } from 'bun:test';
import { RECIPE_LIMITS } from '../recipes';
import { sourceUrl } from './job';
import { recipeFromJsonLd } from './json-ld';
import { clean } from './recipe';
import { youtubeRecipe, youtubeWatchUrl } from './youtube';

let n = 0;
const id = (): string => `id-${++n}`;
const page = (recipe: object): string[] => [
  JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebPage' }, recipe] }),
];

describe('recipeFromJsonLd', () => {
  test('reads @graph, an array @type and HowToSection', () => {
    const out = recipeFromJsonLd(
      page({
        '@type': ['Recipe', 'NewsArticle'],
        name: 'Lentil &amp; lemon soup',
        description: '<p>Warm.</p>',
        author: [{ '@type': 'Person', name: 'Sam Cook' }],
        recipeIngredient: ['1 1/2 cups red lentils, rinsed', 'salt to taste'],
        recipeInstructions: [
          {
            '@type': 'HowToSection',
            name: 'Soup',
            itemListElement: [
              { '@type': 'HowToStep', text: 'Boil.' },
              { '@type': 'HowToStep', text: 'Blend.' },
            ],
          },
          { '@type': 'HowToStep', text: 'Serve.' },
        ],
        recipeYield: ['4', '4 servings'],
        prepTime: 'PT0H15M0S',
        cookTime: 'PT90M',
        suitableForDiet: 'https://schema.org/VeganDiet',
        image: 'https://example.com/soup.jpg',
      }),
      id,
    );
    expect(out?.document).toMatchObject({
      name: 'Lentil & lemon soup',
      description: 'Warm.',
      citation: 'Sam Cook',
      image: null,
      recipeYield: { value: 4, unitText: 'servings' },
      prepTime: 'PT15M',
      cookTime: 'PT1H30M',
      suitableForDiet: ['VeganDiet'],
    });
    const [lentils, salt] = out?.document.recipeIngredient[0]?.items ?? [];
    expect(lentils).toMatchObject({
      name: 'red lentils',
      quantity: { value: 1.5 },
      unitText: 'cups',
      preparation: 'rinsed',
    });
    // No amount to read: the line is kept whole and flagged.
    expect(salt).toMatchObject({ name: 'salt to taste', quantity: null });
    expect(out?.unparsedIngredientIds).toEqual([salt?.id ?? '']);
    expect(out?.document.recipeInstructions.map((s) => [s.name, s.itemListElement.map((x) => x.text)])).toEqual([
      ['Soup', ['Boil.', 'Blend.']],
      [null, ['Serve.']],
    ]);
    expect(out?.unverifiedFields).toContain('recipeIngredient');
    expect(out?.unverifiedFields).not.toContain('image');
  });

  test("the page's own recipe notes become the notes", () => {
    const out = recipeFromJsonLd(
      page({ '@type': 'Recipe', name: 'Rice', recipeIngredient: ['1 cup rice'] }),
      id,
      '<br>1. Or jasmine.<br><br>2. Rinse&nbsp;well.',
    );
    expect(out?.document.notes).toBe('1. Or jasmine.\n2. Rinse well.');
  });

  test('over-long and over-many content is kept within the limits, not dropped', () => {
    const long = 'word '.repeat(100).trim();
    const out = recipeFromJsonLd(
      page({
        '@type': 'Recipe',
        name: 'x'.repeat(500),
        recipeIngredient: [long, ...Array.from({ length: RECIPE_LIMITS.ingredients }, (_, i) => `${i + 1} g flour`)],
        recipeInstructions: `One.\nTwo.`,
      }),
      id,
    );
    const items = out?.document.recipeIngredient[0]?.items ?? [];
    expect(items).toHaveLength(RECIPE_LIMITS.ingredients);
    expect(`${items[0]?.name} ${items[0]?.preparation}`.length).toBeLessThanOrEqual(401);
    expect(out?.document.name).toHaveLength(RECIPE_LIMITS.name);
    expect(out?.document.notes).toContain('200 g flour');
    expect(out?.document.recipeInstructions[0]?.itemListElement).toHaveLength(2);
  });

  test('no recipe, a broken block or a bare name gives null', () => {
    expect(recipeFromJsonLd(['not json', JSON.stringify({ '@type': 'Article', name: 'x' })], id)).toBeNull();
    expect(recipeFromJsonLd(page({ '@type': 'Recipe', name: 'Only a name' }), id)).toBeNull();
    expect(recipeFromJsonLd([], id)).toBeNull();
  });
});

test('youtubeWatchUrl accepts video links only', () => {
  const watch = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
  for (const u of [
    watch,
    'https://youtu.be/jNQXAC9IVRw?t=3',
    'https://m.youtube.com/shorts/jNQXAC9IVRw',
    'http://youtube.com/live/jNQXAC9IVRw',
  ]) {
    expect(youtubeWatchUrl(u)).toBe(watch);
  }
  for (const u of ['https://youtube.com/@jawed', 'https://youtube.com.evil.example/watch?v=jNQXAC9IVRw', 'nonsense']) {
    expect(youtubeWatchUrl(u)).toBeNull();
  }
});

test('a YouTube draft has no ingredients, and they stay unverified', () => {
  const out = youtubeRecipe({ title: 'Me at the zoo', author_name: 'jawed' });
  expect(out?.document).toMatchObject({ name: 'Me at the zoo', citation: 'jawed (YouTube)', recipeIngredient: [] });
  expect(out?.unverifiedFields).toEqual(['name', 'citation', 'recipeIngredient', 'recipeInstructions']);
  expect(youtubeRecipe({})).toBeNull();
});

test('sourceUrl takes plain web addresses only', () => {
  expect(sourceUrl('https://example.com/a b')).toBe('https://example.com/a%20b');
  for (const bad of ['javascript:alert(1)', 'ftp://example.com', 'https://user:pw@example.com/', 'example.com']) {
    expect(sourceUrl(bad)).toBeNull();
  }
});

// A hostile page must not stall the worker: each of these took many seconds, or threw, before.
test('huge and adversarial input is handled quickly and stays storable', () => {
  const started = performance.now();
  const spaces = ' '.repeat(300_000);
  const out = recipeFromJsonLd(
    page({
      '@type': 'Recipe',
      name: 'Soup',
      description: '<br'.repeat(100_000),
      recipeIngredient: [`a,${',-;'.repeat(100_000)}x`, `b${spaces}c`, `${'9'.repeat(400)} g salt`],
      recipeInstructions: [
        { '@type': 'HowToSection', name: 'n '.repeat(100_000), itemListElement: Array(200_000).fill('Go.') },
      ],
    }),
    id,
  );
  expect(performance.now() - started).toBeLessThan(5000);
  const salt = out?.document.recipeIngredient[0]?.items.at(-1);
  expect(salt?.quantity).toBeNull();
  expect(out?.unparsedIngredientIds).toContain(salt?.id ?? '');
});

test('a long emoji channel name is not cut through a character', () => {
  const citation = youtubeRecipe({ title: 'x', author_name: `a${'😀'.repeat(150)}` })?.document.citation ?? '';
  expect(citation.isWellFormed()).toBe(true);
  expect(citation.length).toBeLessThanOrEqual(RECIPE_LIMITS.name);
});

test('markup nested to survive one pass leaves no tag opening behind', () => {
  expect(clean('<<b>script>alert(1)')).not.toMatch(/<[a-z/!?]/i);
  expect(clean('<<<i>/p> done <3')).not.toMatch(/<[a-z/!?]/i);
  expect(clean('Bake < 5 min <3')).toBe('Bake < 5 min < 3');
});
