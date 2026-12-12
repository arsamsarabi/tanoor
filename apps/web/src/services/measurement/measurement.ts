// Display-only amounts for the recipe and cooking views: scale first (cooking mode), then convert to the
// cook's unit system. The recipe itself is never changed (P1-E07).
import type { Measurement } from '@tanoor/core/instance';
import { convertAmount, formatQuantity, type Quantity, scaleQuantity } from '@tanoor/core/recipes';

interface Amount {
  quantity: Quantity | null;
  unitText: string | null;
}

/** The cook's own choice, or the instance default while they have not made one. */
export const effectiveMeasurement = (
  own: Measurement | null | undefined,
  instanceDefault: Measurement | undefined,
): Measurement => own ?? instanceDefault ?? 'metric';

export const amountOf = (a: Amount): string =>
  [a.quantity && formatQuantity(a.quantity), a.unitText].filter(Boolean).join(' ');

export interface Shown<T extends Amount> {
  /** The line with its amount scaled and converted. */
  readonly line: T;
  /** What the author wrote (scaled), set only when the amount was converted. */
  readonly authored: string | null;
}

export function shownLine<T extends Amount>(line: T, system: Measurement, factor = 1): Shown<T> {
  const quantity = line.quantity && scaleQuantity(line.quantity, factor);
  if (!quantity) return { line, authored: null };
  const out = convertAmount(quantity, line.unitText, system);
  const authored = amountOf({ quantity, unitText: line.unitText });
  return out.converted
    ? { line: { ...line, quantity: out.quantity, unitText: out.unitText }, authored }
    : { line: { ...line, quantity }, authored: null };
}
