import { expect, test } from 'bun:test';
import {
  CROP_PRESETS,
  clampArea,
  exportSize,
  MAX_EDGE,
  missingPhotos,
  moveAt,
  photoSrcSet,
  placeholderIndex,
  placeholderLook,
} from './photos';

test('presets: 4:3 like the cards, square, wide and the photo’s own shape', () => {
  expect(CROP_PRESETS.map((p) => [p.id, p.aspect])).toEqual([
    ['landscape', 4 / 3],
    ['square', 1],
    ['wide', 16 / 9],
    ['original', null],
  ]);
});

test('the crop is whole pixels inside the image', () => {
  const image = { width: 4000, height: 3000 };
  expect(clampArea({ x: 10.4, y: 20.6, width: 100.5, height: 80.2 }, image)).toEqual({
    x: 10,
    y: 21,
    width: 101,
    height: 80,
  });
  // Overhanging the right and bottom edges, or starting before the left and top.
  expect(clampArea({ x: 3900, y: 2950, width: 500, height: 500 }, image)).toEqual({
    x: 3900,
    y: 2950,
    width: 100,
    height: 50,
  });
  expect(clampArea({ x: -5, y: -5, width: 4010, height: 3010 }, image)).toEqual({ x: 0, y: 0, ...image });
  expect(clampArea({ x: 0, y: 0, width: 0.2, height: 0 }, image)).toMatchObject({ width: 1, height: 1 });
});

test('the export is scaled down to 3200 px on the long edge, never up', () => {
  expect(exportSize({ width: 4000, height: 3000 })).toEqual({ width: MAX_EDGE, height: 2400 });
  expect(exportSize({ width: 3000, height: 6000 })).toEqual({ width: 1600, height: MAX_EDGE });
  expect(exportSize({ width: 800, height: 600 })).toEqual({ width: 800, height: 600 });
});

test('srcset offers the thumb and the display size', () => {
  expect(photoSrcSet('p1')).toBe('/api/media/p1/thumb 480w, /api/media/p1/display 1600w');
});

test('moveAt swaps neighbours and ignores moves off either end', () => {
  expect(moveAt(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
  expect(moveAt(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
  const list = ['a', 'b'];
  expect(moveAt(list, 0, -1)).toBe(list);
  expect(moveAt(list, 1, 1)).toBe(list);
});

test('placeholderIndex is stable per seed, in range, and spreads across seeds', () => {
  const ids = Array.from({ length: 40 }, () => crypto.randomUUID());
  for (const id of ids) {
    expect(placeholderIndex(id, 2)).toBe(placeholderIndex(id, 2));
    expect([0, 1]).toContain(placeholderIndex(id, 2));
  }
  expect(new Set(ids.map((id) => placeholderIndex(id, 2))).size).toBe(2);
  expect(placeholderIndex('anything', 0)).toBe(0);
});

test('placeholderLook is stable per name and gives a library many looks, not one repeated picture', () => {
  expect(placeholderLook('Red lentil dal', 2)).toEqual(placeholderLook('Red lentil dal', 2));
  const names = Array.from({ length: 40 }, (_, i) => `Recipe ${i}`);
  const looks = new Set(names.map((n) => JSON.stringify(placeholderLook(n, 2))));
  expect(looks.size).toBeGreaterThan(20);
  expect(placeholderLook('x', 0).picture).toBe(0);
});

test('missingPhotos counts the photos a restore could not bring back', () => {
  const doc = (image: string | null, gallery: string[]): Parameters<typeof missingPhotos>[0] => ({
    image,
    gallery,
    recipeInstructions: [],
  });
  expect(missingPhotos(doc('a', ['b', 'c']), doc('a', ['c']))).toBe(1);
  expect(missingPhotos(doc(null, []), doc(null, []))).toBe(0);
});
