import type { Visibility } from '../instance';

export interface Shared {
  ownerUserId: string;
  visibility: Visibility;
  /** Set when an admin hid the recipe: then only its owner can read it, whatever its visibility. */
  hiddenAt?: Date | null;
}

/** What reaches a viewer beyond the visibility itself. Both are false for a visitor. */
export interface Reach {
  /** A household grant shows this viewer the recipe (`repo.isRecipeGranted`). */
  granted: boolean;
  /** The viewer follows the owner. Only ever true for a Followers recipe. */
  follows: boolean;
}

export const NO_REACH: Reach = { granted: false, follows: false };

/**
 * The one read rule, written as a list of what is allowed so a new visibility opens nothing by default.
 * Public and Unlisted: anyone with the link, signed out too (viewer null). Followers: cooks who follow the
 * owner. Private: household members a grant reaches. A grant also reaches a Followers recipe. A hidden recipe
 * is owner-only, grants and follows or not.
 */
export function canRead(recipe: Shared, viewerUserId: string | null, reach: Reach): boolean {
  if (recipe.ownerUserId === viewerUserId) return true;
  if (recipe.hiddenAt) return false;
  switch (recipe.visibility) {
    case 'public':
    case 'unlisted':
      return true;
    case 'followers':
      return reach.follows || reach.granted;
    case 'private':
      return reach.granted;
    default:
      return false;
  }
}

/** Where a recipe appears in a list: the library is the viewer's own recipes, Explore and search are Public only. */
export function isListedOn(recipe: Shared, surface: 'library' | 'explore', viewerUserId: string | null): boolean {
  return surface === 'library' ? recipe.ownerUserId === viewerUserId : recipe.visibility === 'public';
}

/**
 * Whether an adaptation may name or link its original. Unlisted is readable by anyone with the link, so
 * canRead would leak an Unlisted original's secret URL through a Public adaptation: only Public, its owner, or a
 * viewer a household grant or a follow already shows it to.
 */
export function canLinkOriginal(original: Shared, viewerUserId: string | null, reach: Reach): boolean {
  return (
    original.ownerUserId === viewerUserId ||
    (!original.hiddenAt && (original.visibility === 'public' || reach.granted || reach.follows))
  );
}

/** datePublished: set each time the recipe becomes Public, otherwise unchanged. */
export function publishedAt(current: Date | null, from: Visibility, to: Visibility, now: Date): Date | null {
  return to === 'public' && from !== 'public' ? now : current;
}
