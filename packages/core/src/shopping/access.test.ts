import { expect, test } from 'bun:test';
import { shoppingListActions } from './access';

test('the owner may do everything with a list, anyone else nothing', () => {
  expect(shoppingListActions({ ownerUserId: 'ann' }, 'ann')).toEqual(['view', 'edit', 'manage']);
  expect(shoppingListActions({ ownerUserId: 'ann' }, 'bob')).toEqual([]);
});
