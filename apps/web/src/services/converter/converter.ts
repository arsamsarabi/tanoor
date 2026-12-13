// The kitchen converter's rules (P2-E03): which units each kind of conversion offers, what a typed amount
// means, and the result. The units and factors are core's table; only an ingredient conversion uses a
// density, and only that result is approximate.
import {
  convertUnit,
  DENSITIES,
  type DensityIngredient,
  formatQuantity,
  parseQuantity,
  type Quantity,
  scaleQuantity,
  unitOf,
} from '@tanoor/core/recipes';

export const CONVERTER_CATEGORIES = ['weight', 'volume', 'liquid', 'temperature', 'length', 'ingredient'] as const;
export type ConverterCategory = (typeof CONVERTER_CATEGORIES)[number];
export const CONVERTER_INGREDIENTS = Object.keys(DENSITIES) as readonly DensityIngredient[];

const WEIGHT = ['g', 'kg', 'oz', 'lb'] as const;
const VOLUME = ['tsp', 'tbsp', 'cup', 'ml', 'l'] as const;
const LIQUID = ['ml', 'l', 'fl oz', 'cup', 'pt', 'qt', 'gal'] as const;
const UNITS: Readonly<Record<ConverterCategory, readonly string[]>> = {
  weight: WEIGHT,
  volume: VOLUME,
  liquid: LIQUID,
  temperature: ['°c', '°f'],
  length: ['mm', 'cm', 'in'],
  ingredient: [...WEIGHT, 'tsp', 'tbsp', 'cup', 'fl oz', 'ml', 'l'],
};

export interface ConverterForm {
  readonly category: ConverterCategory;
  readonly amount: string;
  readonly from: string;
  readonly to: string;
  /** Used by the ingredient category only. */
  readonly ingredient: DensityIngredient;
}

const start = (category: ConverterCategory, amount: string, from: string, to: string): ConverterForm => ({
  category,
  amount,
  from,
  to,
  ingredient: 'plainFlour',
});
const STARTS: Readonly<Record<ConverterCategory, ConverterForm>> = {
  weight: start('weight', '1', 'oz', 'g'),
  volume: start('volume', '1', 'cup', 'ml'),
  liquid: start('liquid', '1', 'pt', 'ml'),
  temperature: start('temperature', '180', '°c', '°f'),
  length: start('length', '1', 'in', 'cm'),
  ingredient: start('ingredient', '1', 'cup', 'g'),
};
export const converterStart = (category: ConverterCategory): ConverterForm => STARTS[category];

export const unitsFrom = (category: ConverterCategory): readonly string[] => UNITS[category];

/** An ingredient conversion goes from weight to volume or back; every other kind stays in its own list. */
export function unitsTo(category: ConverterCategory, from: string): readonly string[] {
  const units = UNITS[category];
  return category === 'ingredient' ? units.filter((u) => unitOf(u)?.dim !== unitOf(from)?.dim) : units;
}

export function withFrom(form: ConverterForm, from: string): ConverterForm {
  const targets = unitsTo(form.category, from);
  const to = targets.includes(form.to) ? form.to : unitOf(from)?.dim === 'mass' ? 'cup' : 'g';
  return { ...form, from, to };
}

/** Another kind of conversion, keeping the amount when its unit still makes sense: cups of flour, then by weight. */
export function withCategory(form: ConverterForm, category: ConverterCategory): ConverterForm {
  const base = converterStart(category);
  if (!UNITS[category].includes(form.from)) return base;
  const next = withFrom({ ...base, amount: form.amount, ingredient: form.ingredient }, form.from);
  return next.to === next.from ? { ...next, to: base.from } : next;
}

/** How a unit is written beside a number. */
export const unitSymbol = (unit: string): string => (unit.startsWith('°') ? unit.toUpperCase() : unit);

/** Amounts as recipes write them ("1 1/2", "½", "2-3"); a temperature may also be zero or below. */
function parseAmount(text: string, signed: boolean): Quantity | null {
  const quantity = parseQuantity(text);
  if (quantity || !signed) return quantity;
  const plain = text.trim().replace('−', '-');
  return /^-?\d+(\.\d+)?$/.test(plain) ? { value: Number(plain) } : null;
}

/** A calculator's rounding, not a kitchen's; an estimate gets no decimals it can't back up. */
function format(value: number, approximate: boolean): string {
  const size = Math.abs(value);
  // Below 1, significant figures: a pinch of salt in pounds must not read as 0.
  if (size < 1) return String(Number(value.toPrecision(approximate ? 2 : 4)));
  return String(Number(value.toFixed(approximate && size >= 10 ? 0 : 2)));
}

export type ConverterResult =
  | { readonly status: 'empty' | 'invalid' }
  | { readonly status: 'ok'; readonly text: string; readonly approximate: boolean };

export function converterResult(form: ConverterForm): ConverterResult {
  if (!form.amount.trim()) return { status: 'empty' };
  const quantity = parseAmount(form.amount, form.category === 'temperature');
  if (!quantity) return { status: 'invalid' };
  const approximate = form.category === 'ingredient';
  const density = approximate ? DENSITIES[form.ingredient] : undefined;
  const parts: string[] = [];
  for (const v of [quantity.value, quantity.maxValue]) {
    if (v === undefined) continue;
    const out = convertUnit(v, form.from, form.to, density);
    if (out === null) return { status: 'invalid' };
    parts.push(format(out, approximate));
  }
  return { status: 'ok', text: parts.join('–'), approximate };
}

export interface ConverterLine {
  readonly id: string;
  readonly label: string;
  /** The form this line fills in. It never picks the ingredient: a name is not a density. */
  readonly form: ConverterForm;
}

interface Line {
  readonly id: string;
  readonly name: string;
  readonly quantity?: Quantity | null;
  readonly unitText?: string | null;
}

const categoryOf = (unit: { id: string; dim: string }): ConverterCategory => {
  if (unit.dim === 'mass') return 'weight';
  if (unit.dim === 'volume') return (VOLUME as readonly string[]).includes(unit.id) ? 'volume' : 'liquid';
  return unit.dim === 'length' ? 'length' : 'temperature';
};

/** A recipe's ingredient lines whose unit the table knows, with the amounts as written (scaled while cooking). */
export function converterLines(sections: readonly { readonly items: readonly Line[] }[], factor = 1): ConverterLine[] {
  return sections.flatMap((s) =>
    s.items.flatMap((item: Line) => {
      const unit = unitOf(item.unitText ?? null);
      if (!unit || !item.quantity) return [];
      const amount = formatQuantity(scaleQuantity(item.quantity, factor));
      const category = categoryOf(unit);
      const base = converterStart(category);
      // The category's usual target, or its usual source when the line is already in the target.
      const to = base.to === unit.id ? base.from : base.to;
      return [
        {
          id: item.id,
          label: `${amount} ${item.unitText} ${item.name}`,
          form: { ...base, amount, from: unit.id, to },
        },
      ];
    }),
  );
}
