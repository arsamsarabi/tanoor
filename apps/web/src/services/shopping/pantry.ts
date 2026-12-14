// Pantry rules: when something is past or near its date, and how the shelves are laid out.
import { PANTRY_PLACES } from '@tanoor/core/shopping';
import { addDays } from '@/services/meal-plan';

/** "Soon" is today or this many days after it. */
export const SOON_DAYS = 3;

export type ExpiryState = 'expired' | 'soon' | 'dated';

/**
 * `today` is the viewer's own date. Something dated today can still be used.
 *
 * @example expiryState('2027-01-01', '2027-01-02') // 'expired'
 */
export function expiryState(expires: string | null, today: string): ExpiryState | null {
  if (!expires) return null;
  if (expires < today) return 'expired';
  return expires <= addDays(today, SOON_DAYS) ? 'soon' : 'dated';
}

export interface PlaceGroup<T> {
  /** A preset, the cook's own words, or null for none. */
  readonly place: string | null;
  readonly items: readonly T[];
}

/**
 * The presets, then the cook's own places A to Z, then what has no place. In each, the earliest date first
 * and the undated in the order given.
 */
export function groupByPlace<T extends { readonly location: string | null; readonly expires: string | null }>(
  items: readonly T[],
): PlaceGroup<T>[] {
  const groups = new Map<string, { place: string | null; items: T[] }>();
  for (const item of items) {
    // "Pantry shelf" and "pantry shelf" are one place, shown as first written.
    const key = item.location?.toLowerCase() ?? '';
    const group = groups.get(key) ?? { place: item.location, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  const rank = (place: string | null): number => {
    if (place === null) return PANTRY_PLACES.length + 1;
    const preset = (PANTRY_PLACES as readonly string[]).indexOf(place);
    return preset < 0 ? PANTRY_PLACES.length : preset;
  };
  const date = (i: T): string => i.expires ?? '9999';
  return [...groups.values()]
    .sort((a, b) => rank(a.place) - rank(b.place) || (a.place ?? '').localeCompare(b.place ?? ''))
    .map((g) => ({ place: g.place, items: [...g.items].sort((a, b) => date(a).localeCompare(date(b))) }));
}
