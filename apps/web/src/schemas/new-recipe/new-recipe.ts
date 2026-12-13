import { sourceUrl } from '@tanoor/core/import';
import { z } from 'zod';

/** `?source=` on the new-recipe page: the address being typed in by hand. Anything but a web address is dropped. */
export const newRecipeSearchSchema: z.ZodType<{ source?: string | undefined }, { source?: unknown }> = z.object({
  source: z
    .string()
    .refine((s: string) => sourceUrl(s) !== null)
    .optional()
    .catch(undefined),
});
