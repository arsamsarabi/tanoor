// Ingredient amounts typed as "1 1/2", "½" or "2-3" (a range). Units are free text; display conversion is units.ts.
export interface Quantity {
  value: number;
  maxValue?: number;
}

const GLYPHS: Readonly<Record<string, number>> = {
  '½': 1 / 2,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 1 / 4,
  '¾': 3 / 4,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
  '⅕': 1 / 5,
  '⅖': 2 / 5,
  '⅗': 3 / 5,
  '⅘': 4 / 5,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
};

/** A finite number, or null: enough digits would otherwise make Infinity, which JSON stores as null. */
function parseOne(text: string): number | null {
  const n = readOne(text);
  return n !== null && Number.isFinite(n) ? n : null;
}

function readOne(text: string): number | null {
  const s = text.trim().replace('⁄', '/');
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const frac = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/.exec(s);
  if (frac) return Number(frac[3]) === 0 ? null : Number(frac[1] ?? 0) + Number(frac[2]) / Number(frac[3]);
  const glyph = /^(?:(\d+)\s*)?(\D)$/.exec(s);
  const g = glyph?.[2] === undefined ? undefined : GLYPHS[glyph[2]];
  return g === undefined ? null : Number(glyph?.[1] ?? 0) + g;
}

/** Null when the text is not a positive amount or a rising range. */
export function parseQuantity(text: string): Quantity | null {
  const parts = text.split(/[-–]/);
  if (parts.length > 2) return null;
  const [low, high] = parts.map(parseOne);
  if (low == null || low <= 0) return null;
  if (parts.length === 1) return { value: low };
  return high != null && high > low ? { value: low, maxValue: high } : null;
}

// The web font's Latin subset has only ½ ¼ ¾; any other fraction prints as "1/3", so no fallback face shows mid-line.
const FRACTIONS: ReadonlyArray<readonly [number, number]> = [
  [1, 2],
  [1, 3],
  [2, 3],
  [1, 4],
  [3, 4],
  [1, 8],
  [3, 8],
  [5, 8],
  [7, 8],
  [1, 5],
  [2, 5],
  [3, 5],
  [4, 5],
  [1, 6],
  [5, 6],
];
const LATIN1: Readonly<Record<string, string>> = { '1/2': '½', '1/4': '¼', '3/4': '¾' };

function formatOne(v: number): string {
  const whole = Math.floor(v + 1e-9);
  const rest = v - whole;
  if (rest < 1e-9) return String(whole);
  // A typed 0.33 or 0.67 means a third: within 0.007 counts (the gap between any two of these is at least 0.025).
  const near = FRACTIONS.find(([n, d]) => Math.abs(n / d - rest) < 0.007);
  if (near) {
    const key = `${near[0]}/${near[1]}`;
    return LATIN1[key] ? `${whole || ''}${LATIN1[key]}` : `${whole ? `${whole} ` : ''}${key}`;
  }
  // Rounded text may not parse back to the stored value; the editor keeps stored values (Decision 3).
  return String(Math.round(v * 1e4) / 1e4);
}

export function formatQuantity(q: Quantity): string {
  return q.maxValue === undefined ? formatOne(q.value) : `${formatOne(q.value)}–${formatOne(q.maxValue)}`;
}

// Fractions a kitchen measures in, as parts of a whole (eighths and thirds; formatQuantity prints each).
const KITCHEN_FRACTIONS: readonly number[] = [0, 1 / 8, 1 / 4, 1 / 3, 3 / 8, 1 / 2, 5 / 8, 2 / 3, 3 / 4, 7 / 8, 1];

/** Rounds by the value alone (units are free text): fine below 10, halves to 100, whole beyond. */
export function roundForKitchen(v: number): number {
  if (v < 1 / 8) return Math.max(0.01, Math.round(v * 100) / 100);
  if (v >= 100) return Math.round(v);
  if (v >= 10) return Math.round(v * 2) / 2;
  const whole = Math.floor(v);
  const rest = v - whole;
  let best = 0;
  for (const f of KITCHEN_FRACTIONS) if (Math.abs(f - rest) < Math.abs(best - rest)) best = f;
  return whole + best;
}

/** A quantity times a factor, rounded for the kitchen; a factor of 1 (or within float noise of it) returns it untouched. A range scales both ends. */
export function scaleQuantity(q: Quantity, factor: number): Quantity {
  // Within float noise of 1 (servings/yield of a repeating ratio) is unscaled: no rounding drift on the original amounts.
  if (Math.abs(factor - 1) < 1e-9) return q;
  const value = roundForKitchen(q.value * factor);
  if (q.maxValue === undefined) return { value };
  const maxValue = roundForKitchen(q.maxValue * factor);
  return maxValue > value ? { value, maxValue } : { value };
}
