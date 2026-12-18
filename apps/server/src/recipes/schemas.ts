// Recipe request and response schemas (ADR-008: schema.org Recipe names; extensions say so in
// packages/core/src/recipes/document.ts). Request schemas are strict: unknown keys are refused.
import { z } from '@hono/zod-openapi';
import { SOURCE_URL_MAX } from '@tanoor/core/import';
import { VISIBILITIES } from '@tanoor/core/instance';
import {
  ALLERGENS,
  DIFFICULTIES,
  DOCUMENT_FIELDS,
  isDuration,
  RECIPE_LIMITS,
  RESTRICTED_DIETS,
} from '@tanoor/core/recipes';

const L: typeof RECIPE_LIMITS = RECIPE_LIMITS;
const required = (max: number): z.ZodString => z.string().trim().min(1).max(max);
const optional = (max: number): z.ZodNullable<z.ZodString> => required(max).nullable();
const duration = z
  .string()
  .max(32)
  .refine(isDuration, 'Use an ISO 8601 duration in days, hours and minutes, such as PT1H30M.')
  .nullable();

export const Quantity = z
  .object({ value: z.number().positive().finite(), maxValue: z.number().positive().finite().optional() })
  .strict()
  .refine((q) => q.maxValue === undefined || q.maxValue > q.value, 'A range must rise, such as 2–3.')
  .openapi('Quantity');

const alternative = {
  name: required(L.name),
  quantity: Quantity.nullable(),
  unitText: optional(L.name),
  preparation: optional(L.name),
};
// The editor drops a group with no name and no lines, so the API refuses one: opening and saving stays a no-op.
const namedOrFilled = (s: { name: string | null; items: unknown[] }): boolean => s.name !== null || s.items.length > 0;
const IngredientAlternative = z.object(alternative).strict().openapi('IngredientAlternative');
const IngredientItem = z
  .object({
    id: z.uuid(),
    ...alternative,
    optional: z.boolean(),
    alternatives: z.array(IngredientAlternative).max(L.alternatives),
  })
  .strict()
  .openapi('IngredientItem');
const IngredientSection = z
  .object({ name: optional(L.name), items: z.array(IngredientItem).max(L.ingredients) })
  .strict()
  .refine(namedOrFilled, 'A group needs a name or at least one line.')
  .openapi('IngredientSection');
/** A photo: a media id from POST /media. */
const MediaId = z.uuid();
const HowToStep = z
  .object({ id: z.uuid(), text: required(L.longText), image: MediaId.nullable() })
  .strict()
  .openapi('HowToStep');
const HowToSection = z
  .object({ name: optional(L.name), itemListElement: z.array(HowToStep).max(L.steps) })
  .strict()
  .refine(
    (s) => namedOrFilled({ name: s.name, items: s.itemListElement }),
    'A group needs a name or at least one step.',
  )
  .openapi('HowToSection');

const Diet = z.enum(RESTRICTED_DIETS).openapi('RestrictedDiet');
const Allergen = z.enum(ALLERGENS).openapi('Allergen');

/** The RecipeDocument. Photos are saved with the rest of it, so a cover added mid-edit can't make the save stale. */
export const RecipeInput = z
  .object({
    name: required(L.name),
    description: optional(L.longText),
    /** The cover. */
    image: MediaId.nullable(),
    /** Extension: the extra photos, in order. */
    gallery: z.array(MediaId).max(L.gallery),
    recipeIngredient: z.array(IngredientSection).max(L.sections),
    recipeInstructions: z.array(HowToSection).max(L.sections),
    recipeYield: z
      .object({ value: z.number().positive().finite(), unitText: required(L.name) })
      .strict()
      .nullable(),
    prepTime: duration,
    cookTime: duration,
    /** The author's own total; null when they gave none (readers show prep plus cook). */
    totalTime: duration,
    recipeCuisine: optional(L.name),
    suitableForDiet: z.array(Diet).max(RESTRICTED_DIETS.length),
    allergens: z.array(Allergen).max(ALLERGENS.length),
    difficulty: z.enum(DIFFICULTIES).nullable(),
    notes: optional(L.longText),
    citation: optional(L.longText),
    additionalProperty: z
      .array(z.object({ name: required(L.name), value: required(L.name) }).strict())
      .max(L.additionalProperties),
  })
  .strict()
  .openapi('RecipeInput');

/** A new recipe may say where it was typed in from; schema.org isBasedOn as a URL. */
export const RecipeCreate = RecipeInput.extend({
  isBasedOnUrl: z.string().max(SOURCE_URL_MAX).nullable().optional(),
}).openapi('RecipeCreate');

export const RecipeEdit = RecipeInput.extend({
  /** The version the edit started from; a stale one is refused with 409. */
  version: z.number().int().positive(),
}).openapi('RecipeEdit');

export const RestoreInput = z
  .object({
    /** The recipe's version when the cook chose to restore; a stale one is refused with 409. */
    currentVersion: z.number().int().positive(),
  })
  .strict()
  .openapi('RestoreInput');

export const Person = z.object({ name: z.string() }).openapi('Person');

/** A recipe's author; `handle` is set only when their public page is on. */
export const Author = Person.extend({ handle: z.string().nullable() }).openapi('Author');

export const Recipe = RecipeInput.extend({
  id: z.uuid(),
  author: Author,
  /** The web page or video it was imported from (schema.org isBasedOn, URL form). */
  isBasedOnUrl: z.string().nullable(),
  // Extension: schema.org has no review state. Both are empty for anyone but the owner.
  unverifiedFields: z.array(z.enum(DOCUMENT_FIELDS as [string, ...string[]])),
  unparsedIngredientIds: z.array(z.string()),
  // Extension: schema.org has no visibility, version or viewer-relative terms.
  visibility: z.enum(VISIBILITIES),
  version: z.number().int(),
  /** Whether the signed-in viewer owns it (may edit, share and delete). */
  isOwner: z.boolean(),
  /** How often it was read, for its owner only; null for anyone else. */
  viewCount: z.number().int().nullable(),
  /** An admin hid it: only its owner (and an admin) can open it. Extension: schema.org has no moderation term. */
  hidden: z.boolean(),
  /** Null unless an adaptation; `recipe` is null when the original is gone or may not be shown. */
  isBasedOn: z.object({ recipe: z.object({ id: z.uuid(), name: z.string(), author: Person }).nullable() }).nullable(),
  dateCreated: z.string().datetime(),
  dateModified: z.string().datetime(),
  datePublished: z.string().datetime().nullable(),
}).openapi('Recipe');

export const RecipeId = z.object({ id: z.uuid() });

export const VisibilityInput = z
  .object({ visibility: z.enum(VISIBILITIES) })
  .strict()
  .openapi('VisibilityInput');

// Extension: schema.org has no version history.
export const RecipeVersionSummary = z
  .object({
    version: z.number().int(),
    /** Null once the editor's account is deleted. */
    editor: Person.nullable(),
    dateCreated: z.string().datetime(),
    /** The document fields this version changed; empty for version 1. */
    changedFields: z.array(z.enum(DOCUMENT_FIELDS as [string, ...string[]])),
  })
  .openapi('RecipeVersionSummary');

export const RecipeVersion = RecipeVersionSummary.extend({
  /** The read-only snapshot. */
  document: RecipeInput.extend({ image: z.string().nullable() }),
}).openapi('RecipeVersion');

export const VersionParams = z.object({ id: z.uuid(), version: z.coerce.number().int().positive().max(2_147_483_647) });
