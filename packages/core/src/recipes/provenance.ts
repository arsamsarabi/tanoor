// What an imported recipe's owner still has to check (P2-E00). Extension: schema.org has no term for
// review state; the source address itself is schema.org isBasedOn.
import type { RecipeDocument } from './document';

export interface Unverified {
  unverifiedFields: (keyof RecipeDocument)[];
  unparsedIngredientIds: string[];
}

type Item = RecipeDocument['recipeIngredient'][number]['items'][number];

const itemsById = (doc: RecipeDocument): Map<string, Item> =>
  new Map(doc.recipeIngredient.flatMap((s) => s.items.map((i) => [i.id, i] as const)));

// The editor sends a line back with every field; compare the fields, since jsonb reorders keys.
const sameLine = (a: Item | undefined, b: Item | undefined): boolean =>
  a !== undefined &&
  b !== undefined &&
  a.name === b.name &&
  a.unitText === b.unitText &&
  a.preparation === b.preparation &&
  a.optional === b.optional &&
  a.quantity?.value === b.quantity?.value &&
  a.quantity?.maxValue === b.quantity?.maxValue &&
  a.alternatives.length === b.alternatives.length;

/** After a save: a changed field is the cook's own now, and so is a changed or removed ingredient line. */
export function uncheckedAfterEdit(
  was: Unverified,
  before: RecipeDocument,
  after: RecipeDocument,
  changed: readonly (keyof RecipeDocument)[],
): Unverified {
  const old = itemsById(before);
  const now = itemsById(after);
  return {
    unverifiedFields: was.unverifiedFields.filter((f) => !changed.includes(f)),
    unparsedIngredientIds: was.unparsedIngredientIds.filter((id) => sameLine(old.get(id), now.get(id))),
  };
}

/** Marking an import as checked needs something to check: at least one ingredient and one step. */
export const canVerify = (doc: RecipeDocument): boolean =>
  doc.recipeIngredient.some((s) => s.items.length > 0) &&
  doc.recipeInstructions.some((s) => s.itemListElement.length > 0);
