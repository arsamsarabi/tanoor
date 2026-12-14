// Making and revoking a person's calendar secrets. Every call is for the signed-in user only.
import type { z } from '@hono/zod-openapi';
import { NotFoundError, ValidationError } from '@tanoor/core/errors';
import { type Db, repo } from '@tanoor/db';
import { FEED_PATH } from './feed';
import { DAV_ROOT } from './protocol';
import { CALENDAR_LIMITS, type CalendarConnections } from './schemas';
import { hashAppPassword, hashFeedToken, newAppPassword, newFeedToken } from './secrets';

const base = (appUrl: string): string => appUrl.replace(/\/$/, '');

export async function getConnections(
  db: Db,
  appUrl: string,
  userId: string,
  email: string,
): Promise<z.infer<typeof CalendarConnections>> {
  const [rows, timeZone] = await Promise.all([
    repo.listCalendarCredentials(db, userId),
    repo.findCalendarTimeZone(db, userId),
  ]);
  const used = (r: repo.CalendarCredentialRow): { dateCreated: string; lastUsedAt: string | null } => ({
    dateCreated: r.dateCreated.toISOString(),
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
  });
  const feed = rows.find((r) => r.kind === 'feed');
  return {
    serverUrl: `${base(appUrl)}${DAV_ROOT}/`,
    username: email,
    timeZone: timeZone ?? null,
    appPasswords: rows.filter((r) => r.kind === 'password').map((r) => ({ id: r.id, name: r.name, ...used(r) })),
    feed: feed ? used(feed) : null,
  };
}

export const setTimeZone = (db: Db, userId: string, timeZone: string): Promise<void> =>
  repo.saveCalendarTimeZone(db, userId, timeZone);

/** The first connection records the browser's zone; a chosen one is left alone. */
async function rememberTimeZone(db: Db, userId: string, timeZone: string): Promise<void> {
  if (!(await repo.findCalendarTimeZone(db, userId))) await repo.saveCalendarTimeZone(db, userId, timeZone);
}

export async function createAppPassword(db: Db, userId: string, name: string, timeZone: string): Promise<string> {
  // shortcut: counted then written without a lock, so parallel requests can pass the limit by a few.
  const rows = await repo.listCalendarCredentials(db, userId);
  if (rows.filter((r) => r.kind === 'password').length >= CALENDAR_LIMITS.appPasswords) {
    throw new ValidationError(`You can have up to ${CALENDAR_LIMITS.appPasswords} app passwords. Revoke one first.`);
  }
  const password = newAppPassword();
  await rememberTimeZone(db, userId, timeZone);
  await repo.insertCalendarCredential(db, {
    userId,
    kind: 'password',
    name,
    secretHash: await hashAppPassword(password),
  });
  return password;
}

export async function revokeAppPassword(db: Db, userId: string, id: string): Promise<void> {
  if (!(await repo.deleteCalendarCredential(db, userId, 'password', id))) {
    throw new NotFoundError('app password not found');
  }
}

/** Turns the feed on, or replaces its link: the old one stops working. */
export async function createFeedLink(db: Db, appUrl: string, userId: string, timeZone: string): Promise<string> {
  const token = newFeedToken();
  const secretHash = await hashFeedToken(token);
  await rememberTimeZone(db, userId, timeZone);
  await db.transaction(async (tx) => {
    await repo.deleteCalendarCredential(tx, userId, 'feed');
    await repo.insertCalendarCredential(tx, { userId, kind: 'feed', name: 'feed', secretHash });
  });
  return `${base(appUrl)}${FEED_PATH}/${token}.ics`;
}

export async function removeFeedLink(db: Db, userId: string): Promise<void> {
  await repo.deleteCalendarCredential(db, userId, 'feed');
}
