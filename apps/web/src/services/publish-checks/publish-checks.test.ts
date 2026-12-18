import { expect, test } from 'bun:test';
import { publishChecks } from './publish-checks';

const base = { image: null, description: null, isBasedOn: null, isBasedOnUrl: null };
const byId = (r: Parameters<typeof publishChecks>[0]): Record<string, boolean | string | undefined> =>
  Object.fromEntries(publishChecks(r).map((c) => [c.id, c.ok]));

test('a bare recipe lacks a cover and a description; the credit is never a problem', () => {
  expect(byId(base)).toEqual({ cover: false, description: false, credit: true });
});

test('a cover and a real description pass; a blank description does not', () => {
  expect(byId({ ...base, image: 'm1', description: 'Thin ones.' })).toMatchObject({ cover: true, description: true });
  expect(byId({ ...base, description: '   ' })).toMatchObject({ description: false });
});

test('an imported recipe names its source site; an adaptation names no site', () => {
  const url = 'https://www.example.com/pancakes';
  expect(publishChecks({ ...base, isBasedOnUrl: url }).find((c) => c.id === 'credit')?.host).toBe('www.example.com');
  expect(
    publishChecks({ ...base, isBasedOnUrl: url, isBasedOn: { recipe: null } }).find((c) => c.id === 'credit')?.host,
  ).toBeUndefined();
  expect(
    publishChecks({ ...base, isBasedOnUrl: 'javascript:alert(1)' }).find((c) => c.id === 'credit')?.host,
  ).toBeUndefined();
});
