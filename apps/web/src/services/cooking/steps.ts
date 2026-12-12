import type { Schemas } from '@tanoor/api-client';

export interface CookingStep {
  id: string;
  /** 1-based, continuing across sections. */
  number: number;
  text: string;
  image: string | null;
  /** The section's name, or null for an unnamed one. */
  section: string | null;
}

type Instructions = Schemas['Recipe']['recipeInstructions'];

/** The method as one sequence, each step keeping its section's name. */
export function flattenSteps(instructions: Instructions): CookingStep[] {
  return instructions
    .flatMap((s) => s.itemListElement.map((x) => ({ ...x, section: s.name })))
    .map((x, i): CookingStep => ({ id: x.id, number: i + 1, text: x.text, image: x.image, section: x.section }));
}

/** The `step` search value as a 1-based number inside 1..count; anything else is the first step. */
export function clampStep(value: unknown, count: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 1) return 1;
  return Math.min(n, Math.max(count, 1));
}
