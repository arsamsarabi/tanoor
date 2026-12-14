import { expect, test } from 'bun:test';
import { expiryState, groupByPlace } from './pantry';

test('expired is before today, soon is today and the three days after', () => {
  const at = (d: string): unknown => expiryState(d, '2027-01-30');
  expect(['2027-01-29', '2027-01-30', '2027-02-02', '2027-02-03'].map(at)).toEqual([
    'expired',
    'soon',
    'soon',
    'dated',
  ]);
  expect(expiryState(null, '2027-01-30')).toBeNull();
});

test('presets first, own places A to Z, none last; earliest date first', () => {
  const item = (name: string, location: string | null, expires: string | null = null) => ({ name, location, expires });
  const groups = groupByPlace([
    item('salt', null),
    item('jam', 'Shed'),
    item('peas', 'freezer'),
    item('rice', 'cupboard'),
    item('ham', 'fridge', '2027-02-01'),
    item('butter', 'fridge'),
    item('milk', 'fridge', '2027-01-01'),
    item('wine', 'cellar'),
    item('coal', 'shed'),
  ]);
  expect(groups.map((g) => g.place)).toEqual(['fridge', 'freezer', 'cupboard', 'cellar', 'Shed', null]);
  expect(groups.map((g) => g.items.map((i) => i.name))).toEqual([
    ['milk', 'ham', 'butter'],
    ['peas'],
    ['rice'],
    ['wine'],
    ['jam', 'coal'],
    ['salt'],
  ]);
});
