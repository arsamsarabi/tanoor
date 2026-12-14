import { describe, expect, test } from 'bun:test';
import {
  allowsAdding,
  canChangeRole,
  canInviteAs,
  canRemove,
  DEFAULT_PERMISSIONS,
  HOUSEHOLD_ROLES,
  householdSuccessor,
  inviteCodeFrom,
  normaliseInviteCode,
  PERMISSIONS,
  permissionFor,
  RESOURCE_TYPES,
  strongest,
  withAdding,
} from './index';

describe('grant permissions', () => {
  test('each type has its default per role, and an override replaces it for that role only', () => {
    for (const type of RESOURCE_TYPES)
      for (const role of HOUSEHOLD_ROLES) {
        // A list is shopped from together, so only its viewers are read-only, whatever a grant says.
        const list = type === 'shoppingList';
        const byDefault = list && role !== 'viewer' ? 'WritePermission' : 'ReadPermission';
        expect(DEFAULT_PERMISSIONS[type][role]).toBe(byDefault);
        expect(permissionFor(type, role, {})).toBe(byDefault);
        for (const p of PERMISSIONS) {
          const clamped = list && role === 'viewer' && p === 'WritePermission' ? 'ReadPermission' : p;
          expect(permissionFor(type, role, { [role]: p })).toBe(clamped);
          const other = HOUSEHOLD_ROLES.find((r) => r !== role) ?? role;
          expect(permissionFor(type, other, { [role]: p })).toBe(DEFAULT_PERMISSIONS[type][other]);
        }
      }
  });
  test('a shared shopping list is written by default, and a viewer never writes it', () => {
    for (const role of HOUSEHOLD_ROLES) {
      const expected = role === 'viewer' ? 'ReadPermission' : 'WritePermission';
      expect(DEFAULT_PERMISSIONS.shoppingList[role]).toBe(expected);
      expect(permissionFor('shoppingList', role, {})).toBe(expected);
      expect(permissionFor('shoppingList', role, { [role]: 'WritePermission' })).toBe(expected);
      expect(permissionFor('shoppingList', role, { [role]: 'none' })).toBe('none');
    }
  });
  test('the strongest of several grants wins', () => {
    expect(strongest([])).toBe('none');
    expect(strongest(['none', 'WritePermission', 'ReadPermission'])).toBe('WritePermission');
  });
});

describe('role rules', () => {
  test('nobody is invited as owner; an admin handles members and viewers only', () => {
    for (const r of HOUSEHOLD_ROLES) expect(canInviteAs(r, 'owner')).toBe(false);
    expect(canInviteAs('owner', 'admin')).toBe(true);
    expect(canInviteAs('admin', 'admin')).toBe(false);
    expect(canInviteAs('member', 'viewer')).toBe(false);
    expect(canRemove('admin', 'member')).toBe(true);
    expect(canRemove('admin', 'admin')).toBe(false);
    expect(canRemove('member', 'viewer')).toBe(false);
    expect(canChangeRole('admin', 'member', 'viewer')).toBe(true);
    expect(canChangeRole('admin', 'member', 'admin')).toBe(false);
    expect(canChangeRole('owner', 'admin', 'owner')).toBe(true);
  });
});

test('an invite code survives how people type it', () => {
  const code = inviteCodeFrom(new Uint8Array([0, 1, 18, 19, 20, 21, 22, 23, 24, 25, 26, 31]));
  expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  expect(normaliseInviteCode(` ${code.toLowerCase()} `)).toBe(code.replaceAll('-', ''));
  expect(normaliseInviteCode('oil')).toBe('011');
});

test('who takes over: an owner, else the longest-standing admin, member, then viewer', () => {
  const m = (id: string, role: (typeof HOUSEHOLD_ROLES)[number]) => ({ id, role });
  const list = [m('v', 'viewer'), m('m1', 'member'), m('a', 'admin'), m('m2', 'member')];
  expect(householdSuccessor(list)?.id).toBe('a');
  expect(householdSuccessor(list.filter((x) => x.id !== 'a'))?.id).toBe('m1');
  expect(householdSuccessor([...list, m('o', 'owner')])?.id).toBe('o');
  expect(householdSuccessor([])).toBeUndefined();
});

test('view or add: viewers never add, and a none survives the choice', () => {
  const added = withAdding({ admin: 'none' }, true);
  expect(added).toEqual({ owner: 'WritePermission', admin: 'none', member: 'WritePermission' });
  expect(allowsAdding(added)).toBe(true);
  expect(withAdding(added, false)).toEqual({ admin: 'none' });
  expect(allowsAdding({})).toBe(false);
});
