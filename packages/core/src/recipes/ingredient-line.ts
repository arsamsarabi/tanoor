// One line of ingredient text split into amount, unit, name and preparation. Used by "Paste a list" in the
// editor and by website import.
import { parseQuantity, type Quantity } from './quantities';

export interface IngredientLine {
  name: string;
  /** The amount as written and as read; null when the line has none that can be read. */
  amount: { text: string; quantity: Quantity } | null;
  unitText: string;
  preparation: string;
  optional: boolean;
}

const GLYPHS = '½⅓⅔¼¾⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚';
const NUM = `(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?\\s*[${GLYPHS}]?|[${GLYPHS}])`;
const AMOUNT = new RegExp(`^(${NUM}(?:\\s*[-–]\\s*${NUM})?)(?=\\s|$|[^\\d.])`);
// Common units only: anything else stays in the name, where the author can move it.
const UNITS = new Set(
  `cup cups tbsp tbsps tsp tsps tablespoon tablespoons teaspoon teaspoons g gram grams kg kilo kilos ml l litre litres
  liter liters quart quarts pint pints oz ounce ounces lb lbs pound pounds pinch pinches clove cloves can cans tin tins slice slices bunch
  bunches sprig sprigs handful handfuls dash dashes`.split(/\s+/),
);

/** A second measure written after the first, as in "2 cups / 360g rice". */
const OTHER_MEASURE = new RegExp(`^/\\s*(${NUM}\\s*([a-z]+)\\.?)(?=\\s)`, 'i');

/** Undoes what recipe plugins do to a note: "((optional))", and "oil (, neutral)" for "oil, neutral". */
function unwrapped(line: string): string {
  const single = line.replace(/\(\(([^()]*)\)\)/g, '($1)');
  const at = single.indexOf('(,');
  if (at < 0 || !single.endsWith(')')) return single;
  return `${single.slice(0, at).trimEnd()}, ${single.slice(at + 2, -1).trim()}`;
}

/** Where the preparation starts: the first comma that is not inside brackets, or -1. */
function preparationAt(line: string): number {
  let depth = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '(') depth += 1;
    else if (line[i] === ')') depth -= 1;
    else if (line[i] === ',' && depth <= 0) return i;
  }
  // A bracket left open must not hide the comma.
  return depth > 0 ? line.indexOf(',') : -1;
}

/** Null when the line is blank. Amounts that don't parse stay in the name. Nothing is cut to length here. */
export function splitIngredientLine(raw: string): IngredientLine | null {
  const line = unwrapped(raw.replace(/^\s*[-*•–]\s+/, '').trim());
  if (!line) return null;
  const comma = preparationAt(line);
  let head = (comma < 0 ? line : line.slice(0, comma)).trim();
  let preparation = comma < 0 ? '' : line.slice(comma + 1).trim();
  // The lookarounds here keep both patterns linear on a long run of spaces or commas.
  const optionalRe = /(?<!\s)\s*\(?\boptional\b\)?/i;
  const optional = optionalRe.test(head) || optionalRe.test(preparation);
  head = head.replace(optionalRe, '').replace(/\(\)/g, '').trim();
  preparation = preparation.replace(optionalRe, '').replace(/^[\s,;-]+|(?<![\s,;-])[\s,;-]+$/g, '');
  let amount: IngredientLine['amount'] = null;
  let unitText = '';
  const m = AMOUNT.exec(head);
  const quantity = m && parseQuantity(m[1] as string);
  if (m && quantity) {
    amount = { text: (m[1] as string).trim(), quantity };
    head = head.slice(m[0].length).trim();
    const [first = '', ...rest] = head.split(/\s+/);
    if (rest.length && UNITS.has(first.replace(/\.$/, '').toLowerCase())) {
      unitText = first.replace(/\.$/, '');
      head = rest.join(' ').replace(/^of\s+/i, '');
      const other = OTHER_MEASURE.exec(head);
      if (other && UNITS.has((other[2] as string).toLowerCase())) {
        head = head.slice(other[0].length).trim();
        // shortcut: kept as words, so it does not scale with servings; a second quantity field would.
        preparation = [`or ${other[1]}`, preparation].filter(Boolean).join(', ');
      }
    }
  }
  return { name: head || line, amount, unitText, preparation, optional };
}
