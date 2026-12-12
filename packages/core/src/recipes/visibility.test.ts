import { expect, test } from 'bun:test';
import { ValidationError } from '../errors';
import type { Visibility } from '../instance';
import { assertCoverFor, canLinkOriginal, canRead, isListedOn, publishedAt } from './visibility';

const recipe = (visibility: Visibility): { ownerUserId: string; visibility: Visibility } => ({
  ownerUserId: 'owner',
  visibility,
});

test('canRead: Private is owner-only, Unlisted and Public are open to anyone, signed out too', () => {
  expect([
    canRead(recipe('private'), 'owner'),
    canRead(recipe('private'), 'other'),
    canRead(recipe('private'), null),
  ]).toEqual([true, false, false]);
  for (const v of ['unlisted', 'public'] as const) {
    expect([canRead(recipe(v), 'owner'), canRead(recipe(v), 'other'), canRead(recipe(v), null)]).toEqual([
      true,
      true,
      true,
    ]);
  }
});

test('isListedOn: the library is your own recipes, Explore is Public only', () => {
  expect(isListedOn(recipe('private'), 'library', 'owner')).toBe(true);
  expect(isListedOn(recipe('public'), 'library', 'other')).toBe(false);
  expect(isListedOn(recipe('unlisted'), 'library', null)).toBe(false);
  expect(isListedOn(recipe('public'), 'explore', 'other')).toBe(true);
  expect(isListedOn(recipe('unlisted'), 'explore', 'owner')).toBe(false);
  expect(isListedOn(recipe('private'), 'explore', 'owner')).toBe(false);
});

test('Unlisted and Public need a cover', () => {
  expect(() => assertCoverFor('private', null)).not.toThrow();
  expect(() => assertCoverFor('public', 'img')).not.toThrow();
  expect(() => assertCoverFor('unlisted', null)).toThrow(ValidationError);
  expect(() => assertCoverFor('public', null)).toThrow(ValidationError);
});

test('publishedAt is set on becoming Public and kept otherwise', () => {
  const was = new Date('2026-01-01');
  const now = new Date('2026-06-01');
  expect(publishedAt(null, 'private', 'public', now)).toBe(now);
  expect(publishedAt(was, 'unlisted', 'public', now)).toBe(now);
  expect(publishedAt(was, 'public', 'public', now)).toBe(was);
  expect(publishedAt(was, 'public', 'private', now)).toBe(was);
  expect(publishedAt(null, 'private', 'unlisted', now)).toBeNull();
});

test('canLinkOriginal: only a Public original, or its owner, so an Unlisted link never leaks', () => {
  expect([
    canLinkOriginal(recipe('public'), null),
    canLinkOriginal(recipe('unlisted'), 'other'),
    canLinkOriginal(recipe('unlisted'), 'owner'),
    canLinkOriginal(recipe('private'), 'other'),
  ]).toEqual([true, false, true, false]);
});

test('a hidden recipe is readable by its owner only, whatever its visibility', () => {
  for (const v of ['private', 'unlisted', 'public'] as const) {
    const hidden = { ...recipe(v), hiddenAt: new Date() };
    expect([canRead(hidden, 'owner'), canRead(hidden, 'other'), canRead(hidden, null)]).toEqual([true, false, false]);
  }
  const hiddenOriginal = { ...recipe('public'), hiddenAt: new Date() };
  expect([canLinkOriginal(hiddenOriginal, 'other'), canLinkOriginal(hiddenOriginal, 'owner')]).toEqual([false, true]);
});
