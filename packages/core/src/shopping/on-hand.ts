// "Already have": whether a thing to buy is something in a pantry. Deliberately narrow, because a false match
// makes someone not buy what they need while a miss only costs a second look.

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
