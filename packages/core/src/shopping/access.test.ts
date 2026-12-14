import { expect, test } from 'bun:test';
import { type ShoppingListGrant, shoppingListActions } from './access';

test('the owner may do everything with a list, anyone else nothing', () => {
  expect(shoppingListActions({ ownerUserId: 'ann' }, 'ann')).toEqual(['view', 'edit', 'manage']);
  expect(shoppingListActions({ ownerUserId: 'ann' }, 'bob')).toEqual([]);
});

test('a grant lets the household shop from the list; only the owner manages it, and a viewer only reads', () => {
  const list = { ownerUserId: 'ann' };
  const can = (...grants: ShoppingListGrant[]): readonly string[] => shoppingListActions(list, 'bob', grants);
  for (const role of ['owner', 'admin', 'member'] as const) {
    expect(can({ role, permissions: {} })).toEqual(['view', 'edit']);
  }
  expect(can({ role: 'viewer', permissions: {} })).toEqual(['view']);
  expect(can({ role: 'viewer', permissions: { viewer: 'WritePermission' } })).toEqual(['view']);
  expect(can({ role: 'member', permissions: { member: 'ReadPermission' } })).toEqual(['view']);
  expect(can({ role: 'member', permissions: { member: 'none' } })).toEqual([]);
  // Through two households the stronger grant wins.
  expect(can({ role: 'viewer', permissions: {} }, { role: 'member', permissions: {} })).toEqual(['view', 'edit']);
});
