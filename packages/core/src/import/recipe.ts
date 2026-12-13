// What an importer hands the worker: a document the editor can save, and what nobody has checked yet.
import type { RecipeDocument } from '../recipes';
import { RECIPE_LIMITS } from '../recipes';

export interface ImportedRecipe {
  document: RecipeDocument;
  unverifiedFields: (keyof RecipeDocument)[];
  /** Ingredient lines kept as written because no amount could be read from them. */
  unparsedIngredientIds: string[];
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  deg: '°',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  hellip: '…',
};

const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (whole: string, name: string): string => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
    const code = name[1]?.toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

/**
 * Plain text from a value of an untrusted page: entities decoded, markup removed, control characters and
 * lone surrogates gone (Postgres refuses them). Keeps line breaks, collapses other space. Not a string: ''.
 */
export function clean(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return (
    decode(String(value))
      .replace(/<(br|\/p|\/li)\b[^<>]*>/gi, '\n')
      // One pass over every "<": a tag goes, any other "<" is spaced, so removing tags cannot join a new one.
      .replace(/<(\/?[a-z][^<>]*>)?/gi, (_, tag?: string) => (tag ? '' : '< '))
      .toWellFormed()
      .replace(/(?!\n)\p{Cc}/gu, ' ')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n[\n ]*/g, '\n')
      .trim()
  );
}

/** `text` as pieces of at most `max` characters, cut at a space where there is one. Nothing is lost. */
export function pieces(text: string, max: number): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const space = rest.lastIndexOf(' ', max);
    let at = space > max / 2 ? space : max;
    // Never between the halves of a surrogate pair.
    if (at === max && /[\uD800-\uDBFF]/.test(rest[at - 1] ?? '')) at -= 1;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** A title fitted to the name limit, with an empty rest of the document. */
export const emptyDocument = (name: string): RecipeDocument => ({
  name: pieces(name.replace(/\n/g, ' '), RECIPE_LIMITS.name)[0] ?? '',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [],
  recipeInstructions: [],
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
});
