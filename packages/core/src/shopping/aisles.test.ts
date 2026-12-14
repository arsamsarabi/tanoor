import { expect, test } from 'bun:test';
import { type Aisle, aisleOf } from './aisles';

test.each<[string, Aisle]>([
  ['Potatoes', 'produce'],
  ['cherry tomatoes', 'produce'],
  ['red onion', 'produce'],
  ['tinned tomatoes', 'cupboard'],
  ['coconut milk', 'cupboard'],
  ['olive oil', 'cupboard'],
  ['black pepper', 'cupboard'],
  ['plain flour', 'cupboard'],
  ['semi-skimmed milk', 'dairy'],
  ['eggs', 'dairy'],
  ['chicken thighs', 'meat'],
  ['chicken stock', 'cupboard'],
  ['frozen peas', 'frozen'],
  ['sourdough bread', 'bakery'],
  ['kitchen roll of mystery', 'other'],
  ['سیب', 'other'],
])('%s is in %s', (name, aisle) => {
  expect(aisleOf(name)).toBe(aisle);
});
