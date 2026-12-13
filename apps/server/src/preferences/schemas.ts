import { z } from '@hono/zod-openapi';
import { MEASUREMENTS } from '@tanoor/core/instance';
import { ALLERGENS, RESTRICTED_DIETS } from '@tanoor/core/recipes';

/** The cook's own diets and allergens, in the recipe vocabulary. */
export const Preferences = z
  .object({
    suitableForDiet: z.array(z.enum(RESTRICTED_DIETS)).max(RESTRICTED_DIETS.length),
    allergens: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length),
    /** How to show quantities; null follows the instance default. Display only: recipes are never rewritten. */
    measurement: z.enum(MEASUREMENTS).nullable(),
  })
  .strict()
  .openapi('Preferences');

/** Whether this account has finished or skipped the welcome. Kept apart from Preferences, which is saved whole. */
export const Onboarding = z.object({ done: z.boolean() }).strict().openapi('Onboarding');
