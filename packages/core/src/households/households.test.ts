import { describe, expect, test } from 'bun:test';
import {
  canChangeRole,
  canInviteAs,
  canRemove,
  DEFAULT_PERMISSIONS,
  HOUSEHOLD_ROLES,
  inviteCodeFrom,
  normaliseInviteCode,
  PERMISSIONS,
  permissionFor,
  strongest,
} from './index';

describe('grant permissions', () => {
  test('every role reads by default, and an override replaces the default for that role only', () => {
    for (const type of ['recipe', 'collection'] as const)
      for (const role of HOUSEHOLD_ROLES) {
        expect(DEFAULT_PERMISSIONS[type][role]).toBe('ReadPermission');
        expect(permissionFor(type, role, {})).toBe('ReadPermission');
        for (const p of PERMISSIONS) {
          expect(permissionFor(type, role, { [role]: p })).toBe(p);
          const other = HOUSEHOLD_ROLES.find((r) => r !== role) ?? role;
          expect(permissionFor(type, other, { [role]: p })).toBe('ReadPermission');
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
