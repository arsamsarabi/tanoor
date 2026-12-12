import { z } from '@hono/zod-openapi';
import { REPORT_NOTE_MAX, REPORT_REASONS, VISIBILITIES } from '@tanoor/core/instance';

export const ReportBody = z
  .object({
    reason: z.enum(REPORT_REASONS),
    // Plain text only: the admin queue renders it as text.
    note: z
      .string()
      .trim()
      .max(REPORT_NOTE_MAX)
      .nullable()
      .transform((n) => n || null),
  })
  .strict()
  .openapi('ReportRecipe');

const Level = z.enum(['ok', 'near', 'over']);

export const Usage = z
  .object({
    users: z.object({ used: z.int(), limit: z.int(), level: Level }),
    storage: z.object({ usedBytes: z.number(), limitBytes: z.number(), level: Level }),
  })
  .openapi('Usage');

export const ModerationItem = z
  .object({
    recipe: z.object({
      id: z.uuid(),
      name: z.string(),
      description: z.string().nullable(),
      visibility: z.enum(VISIBILITIES),
      ownerName: z.string(),
    }),
    hidden: z.boolean(),
    openReports: z.int(),
    /** Newest first. The reporter is never named. */
    reports: z.array(z.object({ reason: z.enum(REPORT_REASONS), note: z.string().nullable(), date: z.iso.datetime() })),
  })
  .openapi('ModerationItem');

export const HiddenBody = z.object({ hidden: z.boolean() }).strict().openapi('SetHidden');
