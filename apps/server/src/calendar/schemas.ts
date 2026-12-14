// The web app's calendar connection settings.
import { z } from '@hono/zod-openapi';

export const CALENDAR_LIMITS = { appPasswords: 10, name: 60 } as const;

const isTimeZone = (zone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};
const timeZone = z.string().max(64).refine(isTimeZone, 'That is not a time zone.');

export const TimeZoneInput = z.object({ timeZone }).strict().openapi('CalendarTimeZoneInput');
export const AppPasswordInput = z
  .object({ name: z.string().trim().min(1).max(CALENDAR_LIMITS.name), timeZone })
  .strict()
  .openapi('AppPasswordInput');
export const FeedInput: typeof TimeZoneInput = TimeZoneInput;
export const AppPasswordId = z.object({ id: z.uuid() });

const used = { dateCreated: z.iso.datetime(), lastUsedAt: z.iso.datetime().nullable() };

export const CalendarConnections = z
  .object({
    /** The CalDAV server address. */
    serverUrl: z.string(),
    /** The user name to sign in with. */
    username: z.string(),
    timeZone: z.string().nullable(),
    appPasswords: z.array(z.object({ id: z.uuid(), name: z.string(), ...used })),
    /** Null while the feed link is off. Its URL is shown only when it is made. */
    feed: z.object(used).nullable(),
  })
  .openapi('CalendarConnections');
export const NewAppPassword = z.object({ password: z.string() }).openapi('NewAppPassword');
export const NewFeedLink = z.object({ url: z.string() }).openapi('NewFeedLink');
