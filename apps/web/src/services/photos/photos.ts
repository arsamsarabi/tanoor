// Photo rules the browser applies before an upload: what can be chosen, the crop presets, and the size the
// crop is exported at. The server checks all of it again; these only save a doomed upload.

/** What the server accepts (it checks the content, not this). */
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';
/** The server's upload limit; an export over it is refused before upload. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** The crop is exported at most this long on its long edge: the server's stored size, so nothing is lost. */
export const MAX_EDGE = 3200;
/** A recipe's extra photos (RECIPE_LIMITS.gallery on the server). */
export const MAX_GALLERY = 12;

/** Crop presets: 4:3 matches the library cards. `null` keeps the photo's own shape. */
export const CROP_PRESETS = [
  { id: 'landscape', aspect: 4 / 3 },
  { id: 'square', aspect: 1 },
  { id: 'wide', aspect: 16 / 9 },
  { id: 'original', aspect: null },
] as const;
export type CropPreset = (typeof CROP_PRESETS)[number]['id'];

export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The crop in whole pixels, inside the image, at least 1×1 (the cropper can report fractions or overhang). */
export function clampArea(area: Area, image: Size): Area {
  const x = Math.min(Math.max(0, Math.round(area.x)), image.width - 1);
  const y = Math.min(Math.max(0, Math.round(area.y)), image.height - 1);
  return {
    x,
    y,
    width: Math.max(1, Math.min(Math.round(area.width), image.width - x)),
    height: Math.max(1, Math.min(Math.round(area.height), image.height - y)),
  };
}

/** The exported size: the crop scaled down to MAX_EDGE on its long edge, never up. */
export function exportSize(area: Size, maxEdge: number = MAX_EDGE): Size {
  const scale = Math.min(1, maxEdge / Math.max(area.width, area.height));
  return { width: Math.max(1, Math.round(area.width * scale)), height: Math.max(1, Math.round(area.height * scale)) };
}

/** The URL of a stored photo at a size; the server checks who may read it. */
export const photoUrl = (id: string, size: 'thumb' | 'display'): string => `/api/media/${id}/${size}`;
/** `srcset` for a photo: the thumb is 480 px wide, the display 1600 px (smaller photos are never enlarged). */
export const photoSrcSet = (id: string): string => `${photoUrl(id, 'thumb')} 480w, ${photoUrl(id, 'display')} 1600w`;

/** Moves the entry at `index` up (-1) or down (1); a move off either end returns the list unchanged. */
export function moveAt<T>(list: readonly T[], index: number, by: -1 | 1): readonly T[] {
  const to = index + by;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to] as T, next[index] as T];
  return next;
}

/**
 * Which of `count` placeholder pictures a recipe without a cover shows. Stable per recipe, so a card
 * and its page agree, and spread across recipes so a library isn't one repeated picture.
 */
export function placeholderIndex(seed: string, count: number): number {
  let sum = 0;
  for (const ch of seed) sum += ch.codePointAt(0) ?? 0;
  return count > 0 ? sum % count : 0;
}
