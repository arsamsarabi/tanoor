import { z } from '@hono/zod-openapi';
import { ALLERGENS, RESTRICTED_DIETS } from '@tanoor/core/recipes';

/** The cook's own diets and allergens, in the recipe vocabulary. */
export const Preferences = z
  .object({
    suitableForDiet: z.array(z.enum(RESTRICTED_DIETS)).max(RESTRICTED_DIETS.length),
    allergens: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length),
  })
  .strict()
  .openapi('Preferences');
