import { z } from '@hono/zod-openapi';
import { MEASUREMENTS } from '@tanoor/core/instance';
import { handleProblem } from '@tanoor/core/profiles';
import { ALLERGENS, EXPLORE_SHOWS, RESTRICTED_DIETS } from '@tanoor/core/recipes';
import { PANTRY_REMINDER_MAX_DAYS } from '@tanoor/core/shopping';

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

export const HANDLE_MESSAGES = {
  length: 'The address must be 3 to 30 characters.',
  shape: 'The address can use lowercase letters, digits and single hyphens.',
  reserved: 'That address is reserved.',
} as const;

/** The public address, in lowercase; the pattern and the reserved words are the core rule. */
const handle = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((value, ctx) => {
    const problem = handleProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: HANDLE_MESSAGES[problem] });
  });

/** How you appear: name, a short bio, a photo, and your public page when it is on. */
export const Profile = z
  .object({
    name: z.string(),
    bio: z.string(),
    image: z.string().nullable(),
    handle: z.string().nullable(),
    profilePublic: z.boolean(),
  })
  .openapi('Profile');

export const ProfilePatch = z
  .object({
    name: name.optional(),
    bio: bio.optional(),
    image: image.optional(),
    handle: handle.nullable().optional(),
    profilePublic: z.boolean().optional(),
  })
  .strict()
  .openapi('ProfilePatch');

/** Explore's Show filter as this person last left it. Kept apart from Preferences, which is saved whole. */
export const ExploreShow = z
  .object({ show: z.enum(EXPLORE_SHOWS) })
  .strict()
  .openapi('ExploreShow');

/** Email and badge pantry items this many days before they expire (0 is the day itself); null turns the email off. */
export const PantryReminders = z
  .object({ days: z.number().int().min(0).max(PANTRY_REMINDER_MAX_DAYS).nullable() })
  .strict()
  .openapi('PantryReminders');
