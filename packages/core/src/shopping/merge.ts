// Ingredients from several recipes as one set of things to buy. Cautious on purpose: a wrong merge sends
// someone home with too little, two lines only cost a glance.
import { convertUnit, type Quantity, roundForKitchen, unitOf } from '../recipes';
import { normalise, sameThing } from './on-hand';

export interface IngredientUse {
  name: string;
  quantity: Quantity | null;
  unitText: string | null;
  /** What the recipe's amounts are multiplied by: meal servings over recipe yield. */
  factor: number;
}

export interface MergedIngredient {
  name: string;
  quantity: Quantity | null;
  unitText: string | null;
}

const METRIC = new Set(['g', 'kg', 'ml', 'l']);

/** Amounts add only within one of these: a measuring system of one dimension, or else the same word. */
function measureOf({ quantity, unitText }: IngredientUse): { kind: string; word: string } {
  const amount = quantity ? '' : 'no amount ';
  const unit = unitOf(unitText);
  if (quantity && unit && (unit.dim === 'mass' || unit.dim === 'volume')) {
    return { kind: `${unit.dim} ${METRIC.has(unit.id) ? 'metric' : 'US'}`, word: '' };
  }
  return { kind: `${amount}word`, word: unit?.id ?? normalise(unitText ?? '') };
}

const sameMeasure = (a: ReturnType<typeof measureOf>, b: ReturnType<typeof measureOf>): boolean =>
  a.kind === b.kind && (a.word === b.word || (a.word !== '' && b.word !== '' && sameThing(a.word, b.word)));

const longest = (texts: readonly string[]): string => texts.reduce((a, b) => (b.length > a.length ? b : a));

function sum(uses: readonly IngredientUse[]): MergedIngredient {
  const name = longest(uses.map((u) => u.name));
  const first = uses[0] as IngredientUse;
  if (!first.quantity) return { name, quantity: null, unitText: first.unitText };
  if (uses.length === 1 && first.factor === 1) return { name, quantity: first.quantity, unitText: first.unitText };
  // In the largest unit used; words outside the table ("clove", "cloves") take the longer spelling.
  const table = uses.filter((u) => unitOf(u.unitText));
  const unitText = table.length
    ? table.reduce((a, b) => ((convertUnit(1, b.unitText ?? '', a.unitText ?? '') ?? 0) > 1 ? b : a)).unitText
    : longest(uses.map((u) => u.unitText ?? '')) || null;
  const inTarget = (value: number, from: string | null): number =>
    table.length ? (convertUnit(value, from ?? '', unitText ?? '') ?? value) : value;
  let low = 0;
  let high = 0;
  for (const u of uses) {
    const q = u.quantity as Quantity;
    low += inTarget(q.value, u.unitText) * u.factor;
    high += inTarget(q.maxValue ?? q.value, u.unitText) * u.factor;
  }
  const id = unitOf(unitText)?.id;
  // A kitchen fraction of a kilo or a litre would move the amount by grams that matter.
  const round = id === 'kg' || id === 'l' ? (v: number): number => Math.round(v * 100) / 100 : roundForKitchen;
  const value = round(low);
  const maxValue = round(high);
  return { name, quantity: maxValue > value ? { value, maxValue } : { value }, unitText };
}

/** One line for each thing and measure, in the order first met. Names match by the pantry's rule. */
export function mergeIngredients(uses: readonly IngredientUse[]): MergedIngredient[] {
  type Group = { key: string; measure: ReturnType<typeof measureOf>; uses: IngredientUse[] };
  const groups: Group[] = [];
  // Weeks of meals repeat the same lines: look those up rather than comparing with every group again.
  const seen = new Map<string, Group>();
  for (const use of uses) {
    const key = normalise(use.name);
    const measure = measureOf(use);
    const exact = `${key}|${measure.kind}|${measure.word}`;
    let group = key
      ? (seen.get(exact) ?? groups.find((g) => sameThing(g.key, key) && sameMeasure(g.measure, measure)))
      : undefined;
    if (group) group.uses.push(use);
    else {
      group = { key, measure, uses: [use] };
      groups.push(group);
    }
    if (key) seen.set(exact, group);
  }
  return groups.map((g) => sum(g.uses));
}
