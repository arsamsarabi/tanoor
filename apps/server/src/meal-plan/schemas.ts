// Planned meals: names after schema.org Event (and Recipe's recipeYield); mealSlot is Tanoor's own.
import { z } from '@hono/zod-openapi';
import { MEAL_SLOTS } from '@tanoor/core/meal-plans';

export const MEAL_PLAN_LIMITS = { perDay: 20, perPlan: 5000, rangeDays: 62, name: 200, description: 1000 } as const;

// Zod's own date check: 2027-02-30 is refused. Years are bounded so a range can't overflow.
export const MealDay = z.iso.date().refine((d) => d >= '2000-01-01' && d <= '2199-12-31', 'That date is out of range.');
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'A time is HH:MM.');
const name = z.string().trim().min(1).max(MEAL_PLAN_LIMITS.name);
/** Blank means no note. */
const description = z
  .string()
  .trim()
  .max(MEAL_PLAN_LIMITS.description)
  .transform((s) => s || null)
  .nullable();
const recipeYield = z.number().positive().max(10_000).nullable();

export const MealRange = z
  .object({ from: MealDay, to: MealDay })
  .refine((r) => r.from <= r.to, 'from is after to.')
  .refine(
    (r) => Date.parse(r.to) - Date.parse(r.from) < MEAL_PLAN_LIMITS.rangeDays * 86_400_000,
    `Ask for at most ${MEAL_PLAN_LIMITS.rangeDays} days.`,
  );

// biome-ignore lint/nursery/useExplicitType: the inferred Zod types are the point.
export const mealFields = {
  /** The household whose plan it goes on; null for your own. */
  householdId: z.uuid().nullable(),
  startDate: MealDay,
  /** Left out, the time of the slot in your settings. */
  startTime: clock.optional(),
  mealSlot: z.enum(MEAL_SLOTS),
  recipeId: z.uuid().nullable(),
  /** Left out, the recipe's name. */
  name: name.optional(),
  recipeYield,
  description,
};

export const MealEntryInput = z
  .object({
    ...mealFields,
    householdId: mealFields.householdId.default(null),
    recipeId: mealFields.recipeId.default(null),
    recipeYield: recipeYield.default(null),
    description: description.default(null),
  })
  .strict()
  .refine((m) => m.recipeId !== null || m.name !== undefined, 'Name the meal or pick a recipe.')
  .openapi('MealEntryInput');

export const MealEntryPatch = z
  .object(mealFields)
  .partial()
  .extend({ version: z.number().int().positive() })
  .strict()
  .openapi('MealEntryPatch');

export const MealEntry = z
  .object({
    id: z.uuid(),
    household: z.object({ id: z.uuid(), name: z.string() }).nullable(),
    canEdit: z.boolean(),
    startDate: z.string(),
    startTime: z.string(),
    mealSlot: z.enum(MEAL_SLOTS),
    name: z.string(),
    /** The planned recipe, only while you may read it. */
    workFeatured: z.object({ id: z.uuid(), name: z.string() }).nullable(),
    recipeYield: z.number().nullable(),
    description: z.string().nullable(),
    version: z.number().int(),
    dateCreated: z.iso.datetime(),
    dateModified: z.iso.datetime(),
  })
  .openapi('MealEntry');

const slot = z.object({ slot: z.enum(MEAL_SLOTS), time: clock, shown: z.boolean() }).strict();
const slots = z
  .array(slot)
  .length(MEAL_SLOTS.length)
  .refine((all) => new Set(all.map((s) => s.slot)).size === MEAL_SLOTS.length, 'Give each meal once.')
  .refine((all) => all.some((s) => s.shown), 'Keep at least one meal.');

export const MealSettingsInput = z.object({ slots }).strict().openapi('MealSettingsInput');
export const MealSettings = z
  .object({
    slots: z.array(slot),
    /** Where a new meal goes unless you choose: the plan you last added to, else your own (null). */
    defaultHouseholdId: z.uuid().nullable(),
  })
  .openapi('MealSettings');

export const EntryId = z.object({ id: z.uuid() });
export const EntryVersion = z.object({ version: z.coerce.number().int().positive() });
