// The dock's layout maths, from SmoothUI's Dock: where each tile sits and how big it is for a pointer
// position. Pure, so it is tested apart from React (field.test.ts).

/** Resting edge length of every tile, in px. */
export const BASE_SIZE = 48;
/** Resting space between tiles, in px. */
export const GAP = 10;
/** Scale of the tile under the cursor. Calmer than SmoothUI's 1.55: the guide wants the dock to spring, not balloon. */
export const MAGNIFICATION = 1.3;
/** Radius of cursor influence in px: ~3x the item pitch, so growth tapers off across 2-3 neighbours. */
export const DISTANCE = 174;
/** Room between the tiles and the bar's edge, in px. */
export const CHROME_PADDING = 8;
const HALF = 0.5;
const QUARTER = 0.25;
const POINTER_SOLVE_STEPS = 3;

export interface DockField {
  readonly count: number;
  /** 0 at rest, 1 while the pointer is over the dock. */
  readonly influence: number;
  /** 1 turns magnification off (touch screens, Reduce Motion). */
  readonly magnification: number;
  /** Pointer position along the frame, in resting px. */
  readonly pointer: number;
}

/**
 * Raised-cosine falloff: flat near the cursor, flat at the edge of the influence radius. A linear
 * ramp makes it look like only the hovered icon reacts; this curve gives the neighbours real growth.
 */
const falloffAt = (delta: number): number => {
  const spread = Math.abs(delta);
  return spread >= DISTANCE ? 0 : (Math.cos((Math.PI * spread) / DISTANCE) + 1) * HALF;
};

/**
 * Signed integral of `falloffAt` from 0 to `delta`. Laying the row out by integrating the local
 * stretch makes every tile push its neighbours by exactly the space its own growth needs.
 */
const falloffIntegral = (delta: number): number => {
  const sign = delta < 0 ? -1 : 1;
  const spread = Math.min(Math.abs(delta), DISTANCE);
  return sign * ((DISTANCE / (2 * Math.PI)) * Math.sin((Math.PI * spread) / DISTANCE) + spread * HALF);
};

export const restingCenter = (index: number): number => index * (BASE_SIZE + GAP) + BASE_SIZE * HALF;

/** Width of the resting row of tiles, in px. */
export const restingLength = (count: number): number => Math.max(BASE_SIZE, count * (BASE_SIZE + GAP) - GAP);

const gainOf = (field: DockField): number => field.influence * (field.magnification - 1);

export const scaleAt = (index: number, field: DockField): number =>
  1 + gainOf(field) * falloffAt(restingCenter(index) - field.pointer);

/** Shift that keeps the magnified row centred on its resting centre. */
export const centreShift = (field: DockField): number => {
  const first = restingCenter(0) - field.pointer;
  const last = restingCenter(field.count - 1) - field.pointer;
  return (
    (falloffIntegral(first) + falloffIntegral(last)) * HALF + BASE_SIZE * (falloffAt(last) - falloffAt(first)) * QUARTER
  );
};

export const centreAt = (index: number, field: DockField): number => {
  const resting = restingCenter(index);
  return resting + gainOf(field) * (falloffIntegral(resting - field.pointer) - centreShift(field));
};

export const rowLength = (field: DockField): number => {
  const last = Math.max(0, field.count - 1);
  const start = centreAt(0, field) - BASE_SIZE * scaleAt(0, field) * HALF;
  const end = centreAt(last, field) + BASE_SIZE * scaleAt(last, field) * HALF;
  return end - start;
};

/**
 * The cursor arrives in rendered pixels, but the layout is defined in resting coordinates.
 * `rendered = pointer - gain * centreShift(pointer)` is smooth and near-identity, so a few
 * fixed-point steps invert it, which keeps the magnified peak under the cursor.
 */
export const solvePointer = (rendered: number, field: DockField): number => {
  const gain = gainOf(field);
  let pointer = rendered;
  for (let step = 0; step < POINTER_SOLVE_STEPS; step += 1) {
    pointer = rendered + gain * centreShift({ ...field, pointer });
  }
  return pointer;
};

/** Pointer position along the frame from its inline-start edge, so the same maths lays tiles out right to left in RTL. */
export const pointerAlong = (clientX: number, frame: { left: number; right: number }, rtl: boolean): number =>
  rtl ? frame.right - clientX : clientX - frame.left;
