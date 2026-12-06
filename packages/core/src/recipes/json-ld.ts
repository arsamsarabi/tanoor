// schema.org/Recipe JSON-LD for Unlisted and Public pages and the export. Tanoor extensions (allergens,
// difficulty, notes, additionalProperty) have no schema.org term on Recipe, so they are left out.
import { ingredientText, type RecipeDocument } from './document';
import { totalTime } from './durations';

export interface JsonLdInput {
  document: RecipeDocument;
  /** Absolute URL of the cover; null until P1-E03. */
  imageUrl: string | null;
  author: string | null;
  /** Absolute URL of the original recipe, when this is an adaptation. */
  isBasedOn: string | null;
  dateCreated: Date;
  dateModified: Date;
  datePublished: Date | null;
}

export type SchemaOrgRecipe = Record<string, unknown>;

export function toSchemaOrgRecipe(i: JsonLdInput): SchemaOrgRecipe {
  const d = i.document;
  const entries: [string, unknown][] = [
    ['@context', 'https://schema.org'],
    ['@type', 'Recipe'],
    ['name', d.name],
    ['description', d.description],
    ['image', i.imageUrl],
    ['author', i.author && { '@type': 'Person', name: i.author }],
    ['recipeIngredient', d.recipeIngredient.flatMap((s) => s.items.map(ingredientText))],
    [
      'recipeInstructions',
      d.recipeInstructions.flatMap((s): object[] => {
        const steps = s.itemListElement.map((x) => ({ '@type': 'HowToStep', text: x.text }));
        return s.name ? [{ '@type': 'HowToSection', name: s.name, itemListElement: steps }] : steps;
      }),
    ],
    ['recipeYield', d.recipeYield && { '@type': 'QuantitativeValue', ...d.recipeYield }],
    ['prepTime', d.prepTime],
    ['cookTime', d.cookTime],
    ['totalTime', totalTime(d)],
    ['recipeCuisine', d.recipeCuisine],
    ['suitableForDiet', d.suitableForDiet.map((x) => `https://schema.org/${x}`)],
    ['citation', d.citation],
    ['isBasedOn', i.isBasedOn],
    ['dateCreated', i.dateCreated.toISOString()],
    ['dateModified', i.dateModified.toISOString()],
    ['datePublished', i.datePublished?.toISOString()],
  ];
  // Null, undefined and empty lists are dropped so the output holds only what the recipe says.
  return Object.fromEntries(entries.filter(([, v]) => v != null && !(Array.isArray(v) && v.length === 0)));
}
