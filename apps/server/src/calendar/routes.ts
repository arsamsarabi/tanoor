// REST routes for calendar connections. All need a signed-in session; an app password opens none of them.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { ForbiddenError } from '@tanoor/core/errors';
import type { Db } from '@tanoor/db';
import type { Context } from 'hono';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import {
  AppPasswordId,
  AppPasswordInput,
  CalendarConnections,
  FeedInput,
  NewAppPassword,
  NewFeedLink,
  TimeZoneInput,
} from './schemas';
import * as calendar from './service';

const tags = ['Calendar connections'];
/** Better Auth's own age for a fresh session. */
const SIGNED_IN_WITHIN_MS = 24 * 60 * 60_000;
const signedIn = { 401: errors[401], 403: errors[403] } as const;
const write = { 400: errors[400], ...signedIn, 413: errors[413] } as const;

const r = {
  get: createRoute({
    method: 'get',
    path: '/calendar-connections',
    operationId: 'getCalendarConnections',
    tags,
    summary: 'How to connect a calendar app, and what is connected',
    responses: { 200: jsonContent(CalendarConnections, 'Your connections'), ...signedIn },
  }),
  timeZone: createRoute({
    method: 'put',
    path: '/calendar-connections/time-zone',
    operationId: 'setCalendarTimeZone',
    tags,
    summary: 'Choose the time zone your calendar apps’ times are in',
    request: jsonBody(TimeZoneInput),
    responses: { 204: { description: 'Saved' }, ...write },
  }),
  addPassword: createRoute({
    method: 'post',
    path: '/calendar-connections/app-passwords',
    operationId: 'createAppPassword',
    tags,
    summary: 'Make an app password for a calendar app; it is shown once',
    request: jsonBody(AppPasswordInput),
    responses: { 201: jsonContent(NewAppPassword, 'The password'), ...write },
  }),
  removePassword: createRoute({
    method: 'delete',
    path: '/calendar-connections/app-passwords/{id}',
    operationId: 'revokeAppPassword',
    tags,
    summary: 'Revoke an app password',
    request: { params: AppPasswordId },
    responses: { 204: { description: 'Revoked' }, 400: errors[400], ...signedIn, 404: errors[404] },
  }),
  addFeed: createRoute({
    method: 'post',
    path: '/calendar-connections/feed',
    operationId: 'createCalendarFeed',
    tags,
    summary: 'Turn on the read-only feed link, or replace it; the address is shown once',
    request: jsonBody(FeedInput),
    responses: { 201: jsonContent(NewFeedLink, 'The address'), ...write },
  }),
  removeFeed: createRoute({
    method: 'delete',
    path: '/calendar-connections/feed',
    operationId: 'removeCalendarFeed',
    tags,
    summary: 'Turn the feed link off',
    responses: { 204: { description: 'Off' }, ...signedIn },
  }),
};

export interface CalendarRouteDeps {
  db: Db;
  auth: Auth;
  appUrl: string;
  requireEmailVerification: boolean;
}

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function calendarApi(deps?: CalendarRouteDeps): OpenAPIHono<UserVars> {
  const need = (): CalendarRouteDeps => {
    if (!deps) throw new Error('calendar routes ran without a database');
    return deps;
  };
  const app = newApi<UserVars>();
  const paths = ['/calendar-connections', '/calendar-connections/*'];
  const user = requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) });
  for (const path of paths) app.use(path, user);
  app.on(['POST', 'PUT', 'DELETE'], paths, writeLimit);

  const session = async (c: Context): Promise<{ email: string; impersonated: boolean; since: number }> => {
    const found = await need().auth.api.getSession({ headers: c.req.raw.headers });
    return {
      email: found?.user.email ?? '',
      impersonated: Boolean(found && 'impersonatedBy' in found.session && found.session.impersonatedBy),
      since: found ? new Date(found.session.createdAt).getTime() : 0,
    };
  };
  // A secret outlives the session that made it: an admin acting as someone may not make one, and neither may
  // a session signed in long ago.
  const own = async (c: Context): Promise<void> => {
    const { impersonated, since } = await session(c);
    if (impersonated) throw new ForbiddenError('Sign in as yourself to connect a calendar.');
    if (Date.now() - since > SIGNED_IN_WITHIN_MS) {
      throw new ForbiddenError('To connect a calendar, sign out and sign in again.');
    }
    c.header('Cache-Control', 'no-store');
  };

  return app
    .openapi(r.get, async (c) => {
      const { db, appUrl } = need();
      return c.json(await calendar.getConnections(db, appUrl, c.var.userId, (await session(c)).email), 200);
    })
    .openapi(r.timeZone, async (c) => {
      await calendar.setTimeZone(need().db, c.var.userId, c.req.valid('json').timeZone);
      return c.body(null, 204);
    })
    .openapi(r.addPassword, async (c) => {
      await own(c);
      const { name, timeZone } = c.req.valid('json');
      return c.json({ password: await calendar.createAppPassword(need().db, c.var.userId, name, timeZone) }, 201);
    })
    .openapi(r.removePassword, async (c) => {
      await calendar.revokeAppPassword(need().db, c.var.userId, c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.addFeed, async (c) => {
      await own(c);
      const { db, appUrl } = need();
      const url = await calendar.createFeedLink(db, appUrl, c.var.userId, c.req.valid('json').timeZone);
      return c.json({ url }, 201);
    })
    .openapi(r.removeFeed, async (c) => {
      await calendar.removeFeedLink(need().db, c.var.userId);
      return c.body(null, 204);
    });
}
