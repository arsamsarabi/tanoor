import { expect, test } from 'bun:test';
import { setupRedirect } from './setup-redirect';

const fresh = { needsSetup: true, onboarded: false };
const half = { needsSetup: false, onboarded: false };
const done = { needsSetup: false, onboarded: true };

test('a fresh instance sends every page to /setup, but not /setup itself', () => {
  expect(setupRedirect({ path: '/', instance: fresh, isAdmin: false })).toBe('/setup');
  expect(setupRedirect({ path: '/sign-in', instance: fresh, isAdmin: false })).toBe('/setup');
  expect(setupRedirect({ path: '/setup', instance: fresh, isAdmin: false })).toBeNull();
});

test('an admin who has not chosen a purpose goes back to /setup', () => {
  expect(setupRedirect({ path: '/', instance: half, isAdmin: true })).toBe('/setup');
  expect(setupRedirect({ path: '/setup', instance: half, isAdmin: true })).toBeNull();
});

test('/setup goes to the library for the onboarded admin, and home for anyone else', () => {
  expect(setupRedirect({ path: '/setup', instance: done, isAdmin: true })).toBe('/recipes');
  expect(setupRedirect({ path: '/setup', instance: done, isAdmin: false })).toBe('/');
  expect(setupRedirect({ path: '/setup', instance: half, isAdmin: false })).toBe('/');
});

test('everything else stays put', () => {
  expect(setupRedirect({ path: '/', instance: done, isAdmin: true })).toBeNull();
  expect(setupRedirect({ path: '/sign-in', instance: half, isAdmin: false })).toBeNull();
});

test('/styleguide stays put on every instance', () => {
  for (const instance of [fresh, half, done]) {
    expect(setupRedirect({ path: '/styleguide', instance, isAdmin: true })).toBeNull();
  }
});
