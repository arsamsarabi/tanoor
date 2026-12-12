import { z } from '@hono/zod-openapi';

export const COOKING_NOTE_MAX = 10_000;

/** Your private note on a recipe; empty text and no date until you write one. */
export const CookingNote = z
  .object({ text: z.string(), dateModified: z.iso.datetime().nullable() })
  .openapi('CookingNote');

export const CookingNoteInput = z
  .object({ text: z.string().max(COOKING_NOTE_MAX) })
  .strict()
  .openapi('CookingNoteInput');
