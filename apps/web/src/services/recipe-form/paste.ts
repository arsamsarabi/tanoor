// "Paste a list": one ingredient per line, split into amount, unit, name and preparation. Pure, so it is tested without React.
import { parseQuantity, RECIPE_LIMITS } from '@tanoor/core/recipes';
import { type IngredientDraft, newIngredient, type SectionDraft } from './draft';

const GLYPHS = '½⅓⅔¼¾⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚';
const NUM = `(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?\\s*[${GLYPHS}]?|[${GLYPHS}])`;
const AMOUNT = new RegExp(`^(${NUM}(?:\\s*[-–]\\s*${NUM})?)(?=\\s|$|[^\\d.])`);
// Common units only: anything else stays in the name, where the author can move it.
const UNITS = new Set(
  `cup cups tbsp tbsps tsp tsps tablespoon tablespoons teaspoon teaspoons g gram grams kg kilo kilos ml l litre litres
  liter liters oz ounce ounces lb lbs pound pounds pinch pinches clove cloves can cans tin tins slice slices bunch
  bunches sprig sprigs handful handfuls dash dashes`.split(/\s+/),
);

/** One pasted line as an ingredient, or null when it is blank. Amounts that don't parse stay in the name. */
export function parseIngredientLine(raw: string): IngredientDraft | null {
  const line = raw.replace(/^\s*[-*•–]\s+/, '').trim();
  if (!line) return null;
  const comma = line.indexOf(',');
  let head = (comma < 0 ? line : line.slice(0, comma)).trim();
  let preparation = comma < 0 ? '' : line.slice(comma + 1).trim();
  const optionalRe = /\s*\(?\boptional\b\)?/i;
  const optional = optionalRe.test(head) || optionalRe.test(preparation);
  head = head.replace(optionalRe, '').trim();
  preparation = preparation.replace(optionalRe, '').replace(/^[\s,;-]+|[\s,;-]+$/g, '');
  let amount = '';
  let unit = '';
  const m = AMOUNT.exec(head);
  if (m && parseQuantity(m[1] as string)) {
    amount = (m[1] as string).trim();
    head = head.slice(m[0].length).trim();
    const [first = '', ...rest] = head.split(/\s+/);
    if (rest.length && UNITS.has(first.replace(/\.$/, '').toLowerCase())) {
      unit = first.replace(/\.$/, '');
      head = rest.join(' ').replace(/^of\s+/i, '');
    }
  }
  const cap = (s: string): string => s.slice(0, RECIPE_LIMITS.name);
  return {
    ...newIngredient(),
    name: cap(head || line),
    quantity: { text: amount },
    unitText: cap(unit),
    preparation: cap(preparation),
    optional,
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
