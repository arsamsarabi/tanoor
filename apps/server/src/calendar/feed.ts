// The read-only ICS link: whoever holds the secret URL reads what its owner's planner shows. A wrong,
// replaced or turned-off token is a 404.
import { writeMealFeed } from '@tanoor/core/calendar';
import { repo } from '@tanoor/db';
import { Hono } from 'hono';
import { clientIp } from '@/http/client-ip';
import { createLimiter } from '@/http/rate-limit';
import { mayConnect } from './account';
import { type DavDeps, USED_EVERY_MS } from './dav-routes';
import { sharedLinks } from './links';
import { hashFeedToken } from './secrets';

export const FEED_PATH = '/feeds';
/** Meals this old and later are in the feed. */
export const FEED_PAST_DAYS = 90;
const FEED_FUTURE_DAYS = 366;
const TOKEN = /^([A-Za-z0-9_-]{43})\.ics$/;

export function feedRoutes(deps: DavDeps): Hono {
  const app = new Hono();
  const requests = createLimiter({ limit: 60, windowMs: 60_000 });
  const wrong = createLimiter({ limit: 60, windowMs: 60_000 });

  app.get(`${FEED_PATH}/:file`, async (c) => {
    const token = TOKEN.exec(c.req.param('file'))?.[1];
    const found = token && (await repo.findCalendarCredential(deps.db, 'feed', await hashFeedToken(token)));
    const limited = (): Response => c.text('Too many requests', 429, { 'Retry-After': '60' });
    // Only wrong addresses count against an address, so junk from a shared one blocks no real link.
    if (!found || !mayConnect(found.user, deps.requireEmailVerification)) {
      return wrong.allow(clientIp(c, deps.trustedProxy)) ? c.text('Not found', 404) : limited();
    }
    if (!requests.allow(found.id)) return limited();

    const userId = found.user.id;
    const households = await repo.listHouseholdsOf(deps.db, userId);
    const day = (offset: number): string => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const entries = await repo.listMealEntries(
      deps.db,
      userId,
      households.map((h) => h.id),
      day(-FEED_PAST_DAYS),
      day(FEED_FUTURE_DAYS),
    );
    const url = await sharedLinks(deps.db, userId, deps.appUrl, entries, userId);
    const now = new Date();
    if (!found.lastUsedAt || now.getTime() - found.lastUsedAt.getTime() > USED_EVERY_MS) {
      await repo.markCalendarCredentialUsed(deps.db, found.id, now);
    }
    const body = writeMealFeed(
      'Tanoor meals',
      entries.map((e) => ({
        uid: `${e.id}@tanoor`,
        startDate: e.startDate,
        startTime: e.startTime,
        name: e.name,
        recipeYield: e.recipeYield,
        description: e.description,
        url: url(e),
        dateModified: e.dateModified,
        extra: null,
      })),
      (await repo.findCalendarTimeZone(deps.db, userId)) ?? 'UTC',
    );
    return c.body(body, 200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'private, no-store',
    });
  });
  return app;
}
