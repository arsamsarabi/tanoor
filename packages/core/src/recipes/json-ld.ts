// schema.org/Recipe JSON-LD for Unlisted and Public pages and the export. Tanoor extensions (allergens,
// difficulty, notes, additionalProperty) have no schema.org term on Recipe, so they are left out.
import { ingredientText, type RecipeDocument } from './document';
import { totalTime } from './durations';

export interface JsonLdInput {
  document: RecipeDocument;
  /** Absolute URLs of the cover, then the gallery; empty when the recipe has no photos. */
  imageUrls: string[];
  author: string | null;
  /** Absolute URL of the original recipe, only when canLinkOriginal allows it. */
  isBasedOn: string | null;
  dateCreated: Date;
  dateModified: Date;
  datePublished: Date | null;
}

export function toSchemaOrgRecipe(i: JsonLdInput): Record<string, unknown> {
  const d = i.document;
  const entries: [string, unknown][] = [
    ['@context', 'https://schema.org'],
    ['@type', 'Recipe'],
    ['name', d.name],
    ['description', d.description],
    ['image', i.imageUrls],
    ['author', i.author && { '@type': 'Person', name: i.author }],
    ['recipeIngredient', d.recipeIngredient.flatMap((s) => s.items.map(ingredientText))],
    [
      'recipeInstructions',
      d.recipeInstructions.flatMap((s): object[] => {
        const steps = s.itemListElement.map((x) => ({ '@type': 'HowToStep', text: x.text }));
        return s.name ? [{ '@type': 'HowToSection', name: s.name, itemListElement: steps }] : steps;
      }),
    ],
    // Text, not QuantitativeValue: Google's recipe rich results read recipeYield as Text or a number.
    ['recipeYield', d.recipeYield && `${d.recipeYield.value} ${d.recipeYield.unitText}`],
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
