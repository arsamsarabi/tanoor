import { expect, test } from 'bun:test';
import { admitSignUp, PRESETS, presetFor } from '.';

test('each purpose applies the documented bundle (design §7.2)', () => {
  expect(PRESETS.personal).toEqual({
    registration: 'single_user',
    exploreSignedOut: false,
    defaultVisibility: 'private',
    reportButton: false,
    features: { subscriptions: false },
  });
  expect(PRESETS.private_community).toEqual({
    registration: 'invite_only',
    exploreSignedOut: false,
    defaultVisibility: 'private',
    reportButton: true,
    features: { subscriptions: false },
  });
  expect(PRESETS.public_community).toEqual({
    registration: 'open',
    exploreSignedOut: true,
    defaultVisibility: 'private',
    reportButton: true,
    features: { subscriptions: false },
  });
});

test('the preset table is frozen', () => {
  expect(Object.isFrozen(PRESETS.personal)).toBe(true);
  expect(Object.isFrozen(PRESETS.personal.features)).toBe(true);
});

test('presetFor returns a copy, so a caller can never change the table', () => {
  const p = presetFor('personal');
  p.features.subscriptions = true;
  expect(PRESETS.personal.features.subscriptions).toBe(false);
});

test('the first account is always the admin, whatever the policy', () => {
  for (const registration of ['single_user', 'invite_only', 'open'] as const)
    expect(admitSignUp({ users: 0, registration, selfSignUp: true, hasInvite: false })).toEqual({
      ok: true,
      role: 'admin',
    });
});

test('later self sign-ups follow the registration policy', () => {
  const later = { users: 1, selfSignUp: true };
  expect(admitSignUp({ ...later, registration: 'open', hasInvite: false })).toEqual({ ok: true, role: 'user' });
  expect(admitSignUp({ ...later, registration: 'invite_only', hasInvite: true })).toEqual({ ok: true, role: 'user' });
  expect(admitSignUp({ ...later, registration: 'invite_only', hasInvite: false })).toEqual({
    ok: false,
    reason: 'invite_required',
  });
  expect(admitSignUp({ ...later, registration: 'single_user', hasInvite: true })).toEqual({
    ok: false,
    reason: 'closed',
  });
});

test('accounts the admin creates skip the policy', () => {
  expect(admitSignUp({ users: 3, registration: 'single_user', selfSignUp: false, hasInvite: false })).toEqual({
    ok: true,
    role: 'user',
  });
});
