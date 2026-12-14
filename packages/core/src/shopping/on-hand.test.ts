import { expect, test } from 'bun:test';
import { onHandMatcher } from './on-hand';

const same = (a: string, b: string): boolean[] => [onHandMatcher([a])(b), onHandMatcher([b])(a)];

test('the same thing, whatever the case, spacing, punctuation or English plural', () => {
  for (const [a, b] of [
    ['Potato', 'potatoes'],
    ['egg', 'Eggs'],
    ['berry', 'berries'],
    ['peach', 'peaches'],
    ['cookie', 'cookies'],
    ['chilli', 'chillies'],
    ['  Olive  Oil ', 'olive oil'],
    ['semi skimmed milk', 'semi-skimmed milk'],
    // Composed and decomposed forms of the same letter.
    ['crème', 'crème'],
  ] as const) {
    expect(same(a, b), `${a} / ${b}`).toEqual([true, true]);
  }
});

test('anything less certain is a miss, on purpose', () => {
  for (const [a, b] of [
    ['olive oil', 'extra virgin olive oil'],
    ['milk', 'milk, semi-skimmed'],
    ['milk', 'coconut milk'],
    ['potatoes', 'sweet potatoes'],
    ['spring onion', 'onion'],
    ['fresh basil', 'basil'],
    ['leaf', 'leaves'],
    ['coriander', 'cilantro'],
  ] as const) {
    expect(same(a, b), `${a} / ${b}`).toEqual([false, false]);
  }
});

test('a name with no letters or digits never matches, and nothing matches an empty pantry', () => {
  expect(onHandMatcher(['!!', ''])('??')).toBe(false);
  expect(onHandMatcher(['s'])('!')).toBe(false);
  expect(onHandMatcher([])('milk')).toBe(false);
});
