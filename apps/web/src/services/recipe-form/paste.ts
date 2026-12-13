// "Paste a list": one ingredient per line, split into amount, unit, name and preparation. Pure, so it is tested without React.
import { RECIPE_LIMITS, splitIngredientLine } from '@tanoor/core/recipes';
import { type IngredientDraft, newIngredient, type SectionDraft } from './draft';

/** One pasted line as an ingredient, or null when it is blank. Amounts that don't parse stay in the name. */
export function parseIngredientLine(raw: string): IngredientDraft | null {
  const line = splitIngredientLine(raw);
  if (!line) return null;
  const cap = (s: string): string => s.slice(0, RECIPE_LIMITS.name);
  return {
    ...newIngredient(),
    name: cap(line.name),
    quantity: { text: line.amount?.text ?? '' },
    unitText: cap(line.unitText),
    preparation: cap(line.preparation),
    optional: line.optional,
  };
}

/** Every non-blank line, in order. */
export const parseIngredientList = (text: string): IngredientDraft[] =>
  text.split(/\r?\n/).flatMap((l: string): IngredientDraft[] => {
    const item = parseIngredientLine(l);
    return item ? [item] : [];
  });

const isBlank = (i: IngredientDraft): boolean =>
  !(i.name.trim() || i.quantity.text.trim() || i.unitText.trim() || i.preparation.trim()) &&
  i.alternatives.length === 0;

/** Adds pasted ingredients to a group; a group holding only the empty starter line gets them in its place. */
export const addIngredients = (
  sections: readonly SectionDraft<IngredientDraft>[],
  sectionKey: string,
  added: readonly IngredientDraft[],
): SectionDraft<IngredientDraft>[] =>
  sections.map((s: SectionDraft<IngredientDraft>) =>
    s.key !== sectionKey
      ? s
      : { ...s, items: s.items.length === 1 && s.items.every(isBlank) ? [...added] : [...s.items, ...added] },
  );
