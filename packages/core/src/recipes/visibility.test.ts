import { expect, test } from 'bun:test';
import type { Visibility } from '../instance';
import { VISIBILITIES } from '../instance';
import { canLinkOriginal, canRead, isListedOn, NO_REACH, publishedAt, type Reach } from './visibility';

const GRANTED: Reach = { granted: true, follows: false };
const FOLLOWS: Reach = { granted: false, follows: true };

const recipe = (visibility: Visibility): { ownerUserId: string; visibility: Visibility } => ({
  ownerUserId: 'owner',
  visibility,
});

test('canRead: Private is owner-only, Unlisted and Public are open to anyone, signed out too', () => {
  expect([
    canRead(recipe('private'), 'owner', NO_REACH),
    canRead(recipe('private'), 'other', NO_REACH),
    canRead(recipe('private'), null, NO_REACH),
  ]).toEqual([true, false, false]);
  for (const v of ['unlisted', 'public'] as const) {
    expect([
      canRead(recipe(v), 'owner', NO_REACH),
      canRead(recipe(v), 'other', NO_REACH),
      canRead(recipe(v), null, NO_REACH),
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
    canLinkOriginal(recipe('public'), null, NO_REACH),
    canLinkOriginal(recipe('unlisted'), 'other', NO_REACH),
    canLinkOriginal(recipe('unlisted'), 'owner', NO_REACH),
    canLinkOriginal(recipe('private'), 'other', NO_REACH),
  ]).toEqual([true, false, true, false]);
});

test('a hidden recipe is readable by its owner only, whatever its visibility', () => {
  for (const v of VISIBILITIES) {
    const hidden = { ...recipe(v), hiddenAt: new Date() };
    expect([
      canRead(hidden, 'owner', NO_REACH),
      canRead(hidden, 'other', NO_REACH),
      canRead(hidden, null, NO_REACH),
    ]).toEqual([true, false, false]);
  }
  const hiddenOriginal = { ...recipe('public'), hiddenAt: new Date() };
  expect([
    canLinkOriginal(hiddenOriginal, 'other', NO_REACH),
    canLinkOriginal(hiddenOriginal, 'owner', NO_REACH),
  ]).toEqual([false, true]);
});

test('a household grant opens a Private recipe and its attribution, but never a hidden one', () => {
  expect([
    canRead(recipe('private'), 'member', GRANTED),
    canLinkOriginal(recipe('private'), 'member', GRANTED),
  ]).toEqual([true, true]);
  const hidden = { ...recipe('private'), hiddenAt: new Date() };
  expect([canRead(hidden, 'member', GRANTED), canLinkOriginal(hidden, 'member', GRANTED)]).toEqual([false, false]);
});

// Every visibility must have a row here, so adding one without deciding who may read it fails this test.
const WHO: Record<Visibility, Record<'owner' | 'follower' | 'stranger' | 'visitor' | 'granted', boolean>> = {
  private: { owner: true, follower: false, stranger: false, visitor: false, granted: true },
  followers: { owner: true, follower: true, stranger: false, visitor: false, granted: true },
  unlisted: { owner: true, follower: true, stranger: true, visitor: true, granted: true },
  public: { owner: true, follower: true, stranger: true, visitor: true, granted: true },
};

test('canRead: each visibility lets in exactly the readers it names', () => {
  expect(Object.keys(WHO).sort()).toEqual([...VISIBILITIES].sort());
  for (const v of VISIBILITIES) {
    const r = recipe(v);
    expect({
      owner: canRead(r, 'owner', NO_REACH),
      follower: canRead(r, 'fan', FOLLOWS),
      stranger: canRead(r, 'other', NO_REACH),
      visitor: canRead(r, null, NO_REACH),
      granted: canRead(r, 'member', GRANTED),
    }).toEqual(WHO[v]);
  }
});

test('a follow never opens a hidden recipe, and a Followers original is linkable only to its followers', () => {
  const hidden = { ...recipe('followers'), hiddenAt: new Date() };
  expect([canRead(hidden, 'fan', FOLLOWS), canLinkOriginal(hidden, 'fan', FOLLOWS)]).toEqual([false, false]);
  const original = recipe('followers');
  expect([
    canLinkOriginal(original, 'fan', FOLLOWS),
    canLinkOriginal(original, 'other', NO_REACH),
    canLinkOriginal(original, null, NO_REACH),
  ]).toEqual([true, false, false]);
});

test('Explore and the library list the same recipes for every visibility but Public', () => {
  for (const v of VISIBILITIES) expect(isListedOn(recipe(v), 'explore', 'owner')).toBe(v === 'public');
});
