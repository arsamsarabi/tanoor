// What a re-import did, so nothing is left out silently.
import { z } from '@hono/zod-openapi';

const added = z.object({ id: z.uuid(), name: z.string() }).openapi('ImportedRecipe');

export const ImportResult = z
  .object({
    recipes: z.object({
      added: z.array(added),
      updated: z.array(added),
      skipped: z.array(
        z
          .object({
            /** The recipe here; null when there is none. */
            id: z.uuid().nullable(),
            name: z.string(),
            /** `changed`: here already with other content, and updates were not asked for. */
            reason: z.enum(['identical', 'changed', 'duplicate', 'unreadable']),
          })
          .openapi('SkippedRecipe'),
      ),
    }),
    shoppingLists: z.object({
      added: z.array(z.string()),
      skipped: z.array(
        z.object({ name: z.string(), reason: z.enum(['exists', 'limit', 'unreadable']) }).openapi('SkippedList'),
      ),
    }),
    meals: z.object({
      added: z.number().int(),
      /** Planned here already. */
      alreadyThere: z.number().int(),
      /** Added without their recipe, which isn't here: they keep its name. */
      namedOnly: z.number().int(),
      skipped: z.array(
        z
          .object({
            name: z.string(),
            /** The meal's day; null when the file doesn't say a usable one. */
            startDate: z.string().nullable(),
            reason: z.enum(['dayFull', 'planFull', 'duplicate', 'unreadable']),
          })
          .openapi('SkippedMeal'),
      ),
    }),
    /** Photos, earlier versions and labels that could not be brought across. */
    photosLeftOut: z.number().int(),
    versionsLeftOut: z.number().int(),
    labelsLeftOut: z.number().int(),
  })
  .openapi('ImportResult');

export const ImportQuery = z.object({ updateChanged: z.enum(['true', 'false']).optional() });
