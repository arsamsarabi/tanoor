import { expect, test } from 'bun:test';
import { onHandMatcher, pantryMatcher } from './on-hand';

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

test('the latest date among the matches, and none when any match has no date', () => {
  const dated = pantryMatcher([
    { name: 'Eggs', expires: '2027-01-02' },
    { name: 'egg', expires: '2027-01-09' },
    { name: 'milk', expires: '2027-01-01' },
    { name: 'milk', expires: null },
  ]);
  expect(dated('eggs')).toEqual({ expires: '2027-01-09' });
  expect(dated('milk')).toEqual({ expires: null });
  expect(dated('flour')).toBeNull();
});
