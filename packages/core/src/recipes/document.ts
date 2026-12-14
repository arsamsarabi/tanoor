// The recipe's content (ADR-008). Property names are schema.org's; each extension says so.
import { formatQuantity, type Quantity } from './quantities';
import { type Allergen, type Difficulty, RECIPE_LIMITS, type RestrictedDiet } from './vocabulary';

// Extension: schema.org's recipeIngredient is plain text. An item is structured and renders to that text
// with ingredientText. Ids are made by the client and stay stable across edits.
export interface IngredientItem {
  id: string;
  name: string;
  quantity: Quantity | null;
  /** The unit as typed; conversion is P1-E07. */
  unitText: string | null;
  preparation: string | null;
  optional: boolean;
  alternatives: IngredientAlternative[];
}
export type IngredientAlternative = Pick<IngredientItem, 'name' | 'quantity' | 'unitText' | 'preparation'>;
export interface IngredientSection {
  name: string | null;
  items: IngredientItem[];
}

export interface HowToStep {
  id: string;
  text: string;
  /** Media id of the step's photo (schema.org HowToStep.image). */
  image: string | null;
}
export interface HowToSection {
  name: string | null;
  itemListElement: HowToStep[];
}

export interface RecipeDocument {
  name: string;
  description: string | null;
  /** Media id of the cover. */
  image: string | null;
  /** Extension: media ids of the extra photos, in order. schema.org has one multi-valued image; JSON-LD
   * lists the cover first, then these. */
  gallery: string[];
  recipeIngredient: IngredientSection[];
  recipeInstructions: HowToSection[];
  recipeYield: { value: number; unitText: string } | null;
  /** ISO 8601 durations. */
  prepTime: string | null;
  cookTime: string | null;
  totalTime: string | null;
  recipeCuisine: string | null;
  suitableForDiet: RestrictedDiet[];
  /** Extension: schema.org has no allergen term. */
  allergens: Allergen[];
  /** Extension: schema.org has no difficulty term. */
  difficulty: Difficulty | null;
  /** Extension: the author's free-form notes. */
  notes: string | null;
  citation: string | null;
  /** Extension: schema.org has additionalProperty on Product and Place, not Recipe; left out of JSON-LD. */
  additionalProperty: { name: string; value: string }[];
}

// Every document field once; the Record type makes a new RecipeDocument field fail to compile until listed.
const FIELD_SET: Record<keyof RecipeDocument, true> = {
  name: true,
  description: true,
  image: true,
  gallery: true,
  recipeIngredient: true,
  recipeInstructions: true,
  recipeYield: true,
  prepTime: true,
  cookTime: true,
  totalTime: true,
  recipeCuisine: true,
  suitableForDiet: true,
  allergens: true,
  difficulty: true,
  notes: true,
  citation: true,
  additionalProperty: true,
};
export const DOCUMENT_FIELDS: readonly (keyof RecipeDocument)[] = Object.keys(FIELD_SET) as (keyof RecipeDocument)[];

/** What a version row stores. Extension: schema.org has no version history. Version 2 added photos. */
export interface RecipeSnapshot {
  schemaVersion: 1 | 2;
  document: RecipeDocument;
}

export function toSnapshot(document: RecipeDocument): RecipeSnapshot {
  return { schemaVersion: 2, document };
}

/**
 * A stored document with the photo fields a version-1 snapshot (or a row from before P1-E03) lacks:
 * no step photos and an empty gallery. Without this an old step's missing `image` would differ from
 * `null` and an untouched save would write a version.
 */
export function withPhotoFields(doc: RecipeDocument): RecipeDocument {
  return {
    ...doc,
    gallery: doc.gallery ?? [],
    recipeInstructions: doc.recipeInstructions.map((s) => ({
      ...s,
      itemListElement: s.itemListElement.map((x) => ({ ...x, image: x.image ?? null })),
    })),
  };
}

/** Every media id the document names (cover, step photos, gallery), each once. */
export function mediaIdsOf(doc: Pick<RecipeDocument, 'image' | 'gallery' | 'recipeInstructions'>): string[] {
  const steps = doc.recipeInstructions.flatMap((s) => s.itemListElement.map((x) => x.image));
  return [...new Set([doc.image, ...steps, ...doc.gallery].filter((id): id is string => id !== null))];
}

/** The document with each photo id replaced by `to(id)`; null removes it (the gallery shrinks). */
export function mapPhotos(doc: RecipeDocument, to: (id: string) => string | null): RecipeDocument {
  const photo = (id: string | null): string | null => (id === null ? null : to(id));
  return {
    ...doc,
    image: photo(doc.image),
    gallery: doc.gallery.map(to).filter((id): id is string => id !== null),
    recipeInstructions: doc.recipeInstructions.map((s) => ({
      ...s,
      itemListElement: s.itemListElement.map((x) => ({ ...x, image: photo(x.image) })),
    })),
  };
}

/** The document without the photos `ids` lacks: cover and step photos become null, the gallery shrinks. */
export function keepPhotos(doc: RecipeDocument, ids: readonly string[]): RecipeDocument {
  const keep = new Set(ids);
  return mapPhotos(doc, (id) => (keep.has(id) ? id : null));
}

// Deep equality where key order is irrelevant and an absent key equals undefined.
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  }
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
    const x = a as Record<string, unknown>;
    const y = b as Record<string, unknown>;
    return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
  }
  return a === b;
}

/** The document fields that differ, in DOCUMENT_FIELDS order. Other keys (row columns) are ignored. */
export function changedFields(before: RecipeDocument, after: RecipeDocument): (keyof RecipeDocument)[] {
  return DOCUMENT_FIELDS.filter((k) => !same(before[k], after[k]));
}

/** The amount, unit and name of a line, such as "1½ tbsp butter". */
export function amountText(p: IngredientAlternative): string {
  return [p.quantity && formatQuantity(p.quantity), p.unitText, p.name].filter(Boolean).join(' ');
}

/** A line with its preparation, such as "1½ tbsp butter, melted". */
export function lineText(p: IngredientAlternative): string {
  return p.preparation ? `${amountText(p)}, ${p.preparation}` : amountText(p);
}

/** One schema.org recipeIngredient line, e.g. "1½ tbsp butter, melted or 2 tbsp oil (optional)". */
export function ingredientText(item: IngredientItem): string {
  const alternatives = item.alternatives.map((a) => ` or ${lineText(a)}`);
  return `${lineText(item)}${alternatives.join('')}${item.optional ? ' (optional)' : ''}`;
}

export interface DocumentProblem {
  field: keyof RecipeDocument;
  code: 'duplicate_id' | 'too_many' | 'duplicate_label';
}

const hasDuplicates = (values: string[]): boolean => new Set(values).size !== values.length;

/** Structure the field schemas cannot see: ids, list sizes and labels. */
export function documentProblems(doc: RecipeDocument): DocumentProblem[] {
  const out: DocumentProblem[] = [];
  const add = (field: keyof RecipeDocument, code: DocumentProblem['code'], bad: boolean): void => {
    if (bad) out.push({ field, code });
  };
  const items = doc.recipeIngredient.flatMap((s) => s.items);
  const steps = doc.recipeInstructions.flatMap((s) => s.itemListElement);
  const label = (n: string | null): string[] => (n ? [n.trim().toLowerCase()] : []);

  add(
    'recipeIngredient',
    'too_many',
    items.length > RECIPE_LIMITS.ingredients ||
      doc.recipeIngredient.length > RECIPE_LIMITS.sections ||
      items.some((i) => i.alternatives.length > RECIPE_LIMITS.alternatives),
  );
  add(
    'recipeInstructions',
    'too_many',
    steps.length > RECIPE_LIMITS.steps || doc.recipeInstructions.length > RECIPE_LIMITS.sections,
  );
  add('additionalProperty', 'too_many', doc.additionalProperty.length > RECIPE_LIMITS.additionalProperties);
  add('gallery', 'too_many', doc.gallery.length > RECIPE_LIMITS.gallery);

  add('recipeIngredient', 'duplicate_id', hasDuplicates(items.map((x) => x.id)));
  add('recipeInstructions', 'duplicate_id', hasDuplicates(steps.map((x) => x.id)));
  add('gallery', 'duplicate_id', hasDuplicates(doc.gallery));
  add('recipeIngredient', 'duplicate_label', hasDuplicates(doc.recipeIngredient.flatMap((s) => label(s.name))));
  add('recipeInstructions', 'duplicate_label', hasDuplicates(doc.recipeInstructions.flatMap((s) => label(s.name))));
  add('additionalProperty', 'duplicate_label', hasDuplicates(doc.additionalProperty.flatMap((p) => label(p.name))));
  return out;
}
