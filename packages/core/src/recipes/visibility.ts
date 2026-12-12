import { ValidationError } from '../errors';
import type { Visibility } from '../instance';

export interface Shared {
  ownerUserId: string;
  visibility: Visibility;
  /** Set when an admin hid the recipe: then only its owner can read it, whatever its visibility. */
  hiddenAt?: Date | null;
}

/** Private is owner-only; Unlisted and Public open for anyone with the link, signed out too (viewer null). A hidden recipe is owner-only. */
export function canRead(recipe: Shared, viewerUserId: string | null): boolean {
  if (recipe.ownerUserId === viewerUserId) return true;
  return recipe.visibility !== 'private' && !recipe.hiddenAt;
}

/** Where a recipe appears in a list: the library is the viewer's own recipes, Explore and search are Public only. */
export function isListedOn(recipe: Shared, surface: 'library' | 'explore', viewerUserId: string | null): boolean {
  return surface === 'library' ? recipe.ownerUserId === viewerUserId : recipe.visibility === 'public';
}

/**
 * Whether an adaptation may name or link its original. Unlisted is readable by anyone with the link, so
 * canRead would leak an Unlisted original's secret URL through a Public adaptation: only Public, or its owner.
 */
export function canLinkOriginal(original: Shared, viewerUserId: string | null): boolean {
  return original.ownerUserId === viewerUserId || (original.visibility === 'public' && !original.hiddenAt);
}

export function assertCoverFor(visibility: Visibility, image: string | null): void {
  if (visibility !== 'private' && image === null) {
    throw new ValidationError('Add a cover photo before sharing this recipe.');
  }
}

/** datePublished: set each time the recipe becomes Public, otherwise unchanged. */
export function publishedAt(current: Date | null, from: Visibility, to: Visibility, now: Date): Date | null {
  return to === 'public' && from !== 'public' ? now : current;
}
