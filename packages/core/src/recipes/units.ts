// The one table of kitchen units (P1-E07, P2-E03). `convertAmount` is the display-only conversion of a
// recipe line: stored quantities and unit text are never changed, units are free text so only the table's
// are recognised, and only mass and volume are converted, each within itself. `convertUnit` is the
// converter's: an exact unit to unit, crossing mass and volume only when the caller gives a density.
import type { Measurement } from '../instance';
import { type Quantity, roundForKitchen } from './quantities';

export type UnitDimension = 'mass' | 'volume' | 'length' | 'temperature';
type System = 'metric' | 'imperial';
interface Unit {
  /** The table's short name for the unit, whichever of its names was typed. */
  id: string;
  dim: UnitDimension;
  system: System;
  /** Grams, millilitres, millimetres or degrees Celsius in one of the unit. Imperial is US customary (a UK pint or metric cup is a little different). */
  size: number;
  /** Added before scaling: only Fahrenheit, whose zero is not Celsius's. */
  offset: number;
}

const UNITS = new Map<string, Unit>();
function def(names: readonly string[], dim: UnitDimension, system: System, size: number, offset = 0): void {
  const id = names[0] as string;
  for (const n of names) UNITS.set(n, { id, dim, system, size, offset });
}
def(['g', 'gram', 'gramme'], 'mass', 'metric', 1);
def(['kg', 'kilo', 'kilogram', 'kilogramme'], 'mass', 'metric', 1000);
def(['oz', 'ounce'], 'mass', 'imperial', 28.3495);
def(['lb', 'pound'], 'mass', 'imperial', 453.592);
def(['ml', 'millilitre', 'milliliter'], 'volume', 'metric', 1);
def(['l', 'litre', 'liter'], 'volume', 'metric', 1000);
def(['tsp', 'teaspoon'], 'volume', 'imperial', 4.92892);
def(['tbsp', 'tablespoon'], 'volume', 'imperial', 14.7868);
def(['fl oz', 'fluid ounce'], 'volume', 'imperial', 29.5735);
def(['cup'], 'volume', 'imperial', 236.588);
def(['pt', 'pint'], 'volume', 'imperial', 473.176);
def(['qt', 'quart'], 'volume', 'imperial', 946.353);
def(['gal', 'gallon'], 'volume', 'imperial', 3785.41);
def(['mm', 'millimetre', 'millimeter'], 'length', 'metric', 1);
def(['cm', 'centimetre', 'centimeter'], 'length', 'metric', 10);
def(['in', 'inch', 'inches'], 'length', 'imperial', 25.4);
// No bare "c" or "f": in a recipe "c" is usually a cup.
def(['°c', 'celsius'], 'temperature', 'metric', 1);
def(['°f', 'fahrenheit'], 'temperature', 'imperial', 5 / 9, -32);

function recognise(unitText: string | null): Unit | null {
  if (!unitText) return null;
  const key = unitText.toLowerCase().replaceAll('.', '').replace(/\s+/g, ' ').trim();
  // Plurals only for names of three letters or more, so "ls" or "gs" are not units.
  return UNITS.get(key) ?? (key.length > 2 ? UNITS.get(key.replace(/s$/, '')) : undefined) ?? null;
}

/** The table's short name and dimension for a unit as typed, or null when it is not in the table. */
export function unitOf(unitText: string | null): { id: string; dim: UnitDimension } | null {
  const unit = recognise(unitText);
  return unit && { id: unit.id, dim: unit.dim };
}

/**
 * Unrounded conversion between two units of the table. Mass and volume cross only with `gramsPerMl`, an
 * ingredient's density; any other mix of dimensions, or an unknown unit, is null.
 */
export function convertUnit(value: number, from: string, to: string, gramsPerMl?: number): number | null {
  const a = recognise(from);
  const b = recognise(to);
  if (!a || !b) return null;
  let base = (value + a.offset) * a.size;
  if (a.dim !== b.dim) {
    if (!gramsPerMl) return null;
    if (a.dim === 'mass' && b.dim === 'volume') base /= gramsPerMl;
    else if (a.dim === 'volume' && b.dim === 'mass') base *= gramsPerMl;
    else return null;
  }
  return base / b.size - b.offset;
}

/** Metric amounts round by size: grams and millilitres are not measured in eighths. */
function roundMetric(v: number): number {
  if (v < 10) return Math.max(0.5, Math.round(v * 2) / 2);
  if (v < 30) return Math.round(v);
  if (v < 100) return Math.round(v / 5) * 5;
  return Math.round(v / 10) * 10;
}

interface Target {
  unitText: string;
  per: number;
  round: (v: number) => number;
}
const two = (v: number): number => Math.round(v * 100) / 100;
const imperial = (unitText: string, per: number): Target => ({ unitText, per, round: roundForKitchen });

function metricTarget(dim: UnitDimension, base: number): Target {
  if (dim === 'mass')
    return base >= 1000 ? { unitText: 'kg', per: 1000, round: two } : { unitText: 'g', per: 1, round: roundMetric };
  return base >= 1000 ? { unitText: 'l', per: 1000, round: two } : { unitText: 'ml', per: 1, round: roundMetric };
}

function imperialTarget(dim: UnitDimension, base: number): Target {
  if (dim === 'mass') return base >= 453.6 ? imperial('lb', 453.592) : imperial('oz', 28.3495);
  if (base < 15) return imperial('tsp', 4.92892);
  if (base < 59) return imperial('tbsp', 14.7868);
  if (base < 950) return imperial('cup', 236.588);
  return base < 3785 ? imperial('qt', 946.353) : imperial('gal', 3785.41);
}

export interface Converted {
  quantity: Quantity;
  unitText: string | null;
  /** True when the amount was converted, so the screen can say it is approximate. */
  converted: boolean;
}

/** The amount in the chosen system. Unknown units, other-system targets of the same system and `as_authored` return the input. */
export function convertAmount(quantity: Quantity, unitText: string | null, system: Measurement): Converted {
  const unit = recognise(unitText);
  // A recipe's tin sizes and oven temperatures stay as written.
  const display = unit && (unit.dim === 'mass' || unit.dim === 'volume');
  if (system === 'as_authored' || !display || unit.system === system || quantity.value <= 0)
    return { quantity, unitText, converted: false };
  const base = quantity.value * unit.size;
  let target = system === 'metric' ? metricTarget(unit.dim, base) : imperialTarget(unit.dim, base);
  let value = target.round(base / target.per);
  // 999.6 g rounds up to 1000 g: say 1 kg.
  if (system === 'metric' && value >= 1000 && target.per === 1) {
    target = metricTarget(unit.dim, value);
    value = target.round(base / target.per);
  }
  const converted: Quantity = { value };
  if (quantity.maxValue !== undefined) {
    const max = target.round((quantity.maxValue * unit.size) / target.per);
    if (max > value) converted.maxValue = max;
  }
  return { quantity: converted, unitText: target.unitText, converted: true };
}
