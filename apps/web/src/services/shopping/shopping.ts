// Pure rules for shopping items: reading a typed line, and writing and stepping an amount.
import { formatQuantity, parseQuantity, type Quantity, splitIngredientLine } from '@tanoor/core/recipes';

export interface ItemFields {
  readonly name: string;
  readonly quantity: Quantity | null;
  readonly unitText: string | null;
}

/**
 * "2 kg potatoes" → amount 2, unit kg, name potatoes; null when blank. Unlike a recipe line, what follows a
 * comma stays in the name: on a shopping list it says which one to buy.
 *
 * @example parseItemLine('milk, semi-skimmed') // { name: 'milk, semi-skimmed', quantity: null, unitText: null }
 */
export function parseItemLine(line: string): ItemFields | null {
  const split = splitIngredientLine(line);
  if (!split) return null;
  // A bare number has no name left, so the parser hands the line back: keep it as the name only.
  const quantity = split.name === line.trim() ? null : (split.amount?.quantity ?? null);
  return {
    name: [split.name, split.preparation].filter(Boolean).join(', '),
    quantity,
    unitText: split.unitText || null,
  };
}

/**
 * What a pantry reads in a typed line. It is an amount with a unit, or a count: one or less, or before a
 * plural. Any other leading number is part of the name.
 *
 * @example parsePantryLine('6 eggs') // { name: 'eggs', quantity: { value: 6 }, unitText: null }
 * @example parsePantryLine('5 spice') // { name: '5 spice', quantity: null, unitText: null }
 */
export function parsePantryLine(line: string): ItemFields | null {
  const item = parseItemLine(line);
  if (!item) return null;
  // A count stands apart from the name: in "100s and 1000s" the number is part of the word.
  const counted =
    item.quantity && line.trim().endsWith(` ${item.name}`) && (item.quantity.value <= 1 || /s$/i.test(item.name));
  return item.unitText || counted ? item : { name: line.trim(), quantity: null, unitText: null };
}

/** "2 kg", "½", or "" when there is no amount. */
export const amountText = (item: Pick<ItemFields, 'quantity' | 'unitText'>): string =>
  [item.quantity ? formatQuantity(item.quantity) : '', item.unitText ?? ''].filter(Boolean).join(' ');

/** The amount field after − or +. A blank field starts at 1; text that is no amount, or would reach 0, stays. */
export function stepAmount(text: string, delta: 1 | -1): string {
  if (!text.trim()) return delta > 0 ? '1' : text;
  const q = parseQuantity(text);
  if (!q || q.value + delta <= 0) return text;
  return formatQuantity({
    value: q.value + delta,
    ...(q.maxValue === undefined ? {} : { maxValue: q.maxValue + delta }),
  });
}
