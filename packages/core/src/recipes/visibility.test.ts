import { expect, test } from 'bun:test';
import type { Visibility } from '../instance';
import { canLinkOriginal, canRead, isListedOn, publishedAt } from './visibility';

const recipe = (visibility: Visibility): { ownerUserId: string; visibility: Visibility } => ({
  ownerUserId: 'owner',
  visibility,
});

test('canRead: Private is owner-only, Unlisted and Public are open to anyone, signed out too', () => {
  expect([
    canRead(recipe('private'), 'owner', false),
    canRead(recipe('private'), 'other', false),
    canRead(recipe('private'), null, false),
  ]).toEqual([true, false, false]);
  for (const v of ['unlisted', 'public'] as const) {
    expect([
      canRead(recipe(v), 'owner', false),
      canRead(recipe(v), 'other', false),
      canRead(recipe(v), null, false),
    ]).toEqual([true, true, true]);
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
    canLinkOriginal(recipe('public'), null, false),
    canLinkOriginal(recipe('unlisted'), 'other', false),
    canLinkOriginal(recipe('unlisted'), 'owner', false),
    canLinkOriginal(recipe('private'), 'other', false),
  ]).toEqual([true, false, true, false]);
});

test('a hidden recipe is readable by its owner only, whatever its visibility', () => {
  for (const v of ['private', 'unlisted', 'public'] as const) {
    const hidden = { ...recipe(v), hiddenAt: new Date() };
    expect([canRead(hidden, 'owner', false), canRead(hidden, 'other', false), canRead(hidden, null, false)]).toEqual([
      true,
      false,
      false,
    ]);
  }
  const hiddenOriginal = { ...recipe('public'), hiddenAt: new Date() };
  expect([canLinkOriginal(hiddenOriginal, 'other', false), canLinkOriginal(hiddenOriginal, 'owner', false)]).toEqual([
    false,
    true,
  ]);
});

test('a household grant opens a Private recipe and its attribution, but never a hidden one', () => {
  expect([canRead(recipe('private'), 'member', true), canLinkOriginal(recipe('private'), 'member', true)]).toEqual([
    true,
    true,
  ]);
  const hidden = { ...recipe('private'), hiddenAt: new Date() };
  expect([canRead(hidden, 'member', true), canLinkOriginal(hidden, 'member', true)]).toEqual([false, false]);
});
