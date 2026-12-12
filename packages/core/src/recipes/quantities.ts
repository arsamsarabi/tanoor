// Ingredient amounts typed as "1 1/2", "½" or "2-3" (a range). Units are free text; conversion is P1-E07.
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

function parseOne(text: string): number | null {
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

function formatOne(v: number): string {
  const whole = Math.floor(v + 1e-9);
  const rest = v - whole;
  if (rest < 1e-9) return String(whole);
  // A typed 0.33 or 0.67 means a third: show it as one. Close enough is within 0.007, below the gap between any two glyphs.
  const glyph = Object.entries(GLYPHS).find(([, f]) => Math.abs(f - rest) < 0.007)?.[0];
  // Rounded text may not parse back to the stored value; the editor keeps stored values (Decision 3).
  return glyph ? `${whole || ''}${glyph}` : String(Math.round(v * 1e4) / 1e4);
}

export function formatQuantity(q: Quantity): string {
  return q.maxValue === undefined ? formatOne(q.value) : `${formatOne(q.value)}–${formatOne(q.maxValue)}`;
}
