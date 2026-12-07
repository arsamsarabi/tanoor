import { expect, test } from 'bun:test';
import {
  BASE_SIZE,
  centreAt,
  centreShift,
  DISTANCE,
  type DockField,
  pointerAlong,
  restingCenter,
  restingLength,
  scaleAt,
  solvePointer,
} from './field';

// Every pointer position across the frame and a magnification radius beyond each end, a pixel apart.
const pointers = (count: number): number[] =>
  Array.from({ length: Math.ceil(restingLength(count) + 2 * DISTANCE) + 1 }, (_, i) => i - DISTANCE);

test.each([2, 4])('with %i tiles fully magnified, neighbours never overlap', (count) => {
  for (const magnification of [1.3, 1.55]) {
    for (const pointer of pointers(count)) {
      const field: DockField = { count, influence: 1, magnification, pointer };
      for (let i = 0; i + 1 < count; i += 1) {
        const room = centreAt(i + 1, field) - centreAt(i, field);
        const needed = (BASE_SIZE * (scaleAt(i, field) + scaleAt(i + 1, field))) / 2;
        expect(room).toBeGreaterThanOrEqual(needed - 1e-9);
      }
    }
  }
});

test.each([2, 4])('with %i tiles, solvePointer undoes the rendered shift within half a pixel', (count) => {
  for (const pointer of pointers(count)) {
    const field: DockField = { count, influence: 1, magnification: 1.3, pointer };
    const rendered = pointer - 0.3 * centreShift(field);
    expect(Math.abs(solvePointer(rendered, field) - pointer)).toBeLessThan(0.5);
  }
});

test('the pointer is measured from the inline-start edge, so RTL mirrors the row', () => {
  const frame = { left: 100, right: 100 + restingLength(2) };
  // Over the first tile's centre: at the left in LTR, at the right in RTL.
  expect(pointerAlong(100 + restingCenter(0), frame, false)).toBe(restingCenter(0));
  expect(pointerAlong(frame.right - restingCenter(0), frame, true)).toBe(restingCenter(0));
  expect(pointerAlong(100 + restingCenter(1), frame, true)).toBe(restingCenter(0));
});
