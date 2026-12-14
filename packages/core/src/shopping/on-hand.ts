// "Already have": whether a thing to buy is something in a pantry. Deliberately narrow, because a false match
// makes someone not buy what they need while a miss only costs a second look.

/** The places every kitchen has; anything else a cook types is their own. */
export const PANTRY_PLACES = ['fridge', 'freezer', 'cupboard'] as const;
export type PantryPlace = (typeof PANTRY_PLACES)[number];

/** Case, spacing, hyphens and punctuation never matter. */
export const normalise = (name: string): string =>
  name
    .normalize('NFC')
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu)
    ?.join(' ') ?? '';

/** The same name, or an English plural of it at the very end: +s, +es, y to ies. No stemmer. */
export const sameThing = (a: string, b: string): boolean => {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return (
    long === short ||
    long === `${short}s` ||
    long === `${short}es` ||
    (short.endsWith('y') && long === `${short.slice(0, -1)}ies`)
  );
};

/**
 * Matches whole names only, so "milk" never stands for "coconut milk".
 *
 * @example onHandMatcher(['Potatoes'])('potato') // true
 */
export function onHandMatcher(pantryNames: readonly string[]): (name: string) => boolean {
  const have = pantryNames.map(normalise).filter(Boolean);
  return (name: string): boolean => {
    const wanted = normalise(name);
    return wanted !== '' && have.some((h) => sameThing(h, wanted));
  };
}

/** What a pantry holds of one thing. No date means it doesn't go off. */
export interface PantryThing {
  readonly name: string;
  /** `2027-01-31`, or null. */
  readonly expires: string | null;
}

/**
 * `onHandMatcher` with dates: null when nothing matches, else the latest date among what matches, or null
 * in it when any match has none. Whether that date has passed is the viewer's to say, by their own clock.
 */
export function pantryMatcher(things: readonly PantryThing[]): (name: string) => { expires: string | null } | null {
  const have = things.map((t) => ({ matches: onHandMatcher([t.name]), expires: t.expires }));
  return (name: string): { expires: string | null } | null => {
    const found = have.filter((h) => h.matches(name));
    if (!found.length) return null;
    const dates = found.map((h) => h.expires);
    return { expires: dates.includes(null) ? null : (dates.sort().at(-1) ?? null) };
  };
}
