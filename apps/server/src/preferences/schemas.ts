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

const name = z.string().trim().min(1).max(100);
const bio = z.string().trim().max(500);
/** A media id of one of your own uploads; null shows your initials. */
const image = z.uuid().nullable();

/** How you appear: name, a short bio and a photo. */
export const Profile = z.object({ name: z.string(), bio: z.string(), image: z.string().nullable() }).openapi('Profile');

export const ProfilePatch = z
  .object({ name: name.optional(), bio: bio.optional(), image: image.optional() })
  .strict()
  .openapi('ProfilePatch');
