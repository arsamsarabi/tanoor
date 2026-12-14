// Calendar connections: app passwords, the feed link, time zones, and the CalDAV objects over the meal plan.
// Who may see or change a calendar is the server's to decide (mealPlanActions).
import { and, asc, between, eq, gt, inArray, isNull, lt, max, ne, or, type SQL, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import {
  type CalendarCredentialKind,
  calendarCredentials,
  calendarSettings,
  mealPlanCaldav,
  mealPlanChanges,
  mealPlanEntries,
  users,
} from '../schema';
import type { MealEntryRow, MealPlanTarget } from './meal-plans';

export interface CalendarAccount {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  banned: boolean | null;
  banExpires: Date | null;
}

// biome-ignore lint/nursery/useExplicitType: the inferred column types are the point.
const account = {
  id: users.id,
  name: users.name,
  email: users.email,
  emailVerified: users.emailVerified,
  banned: users.banned,
  banExpires: users.banExpires,
};

/** The credential with this hash and kind, and whose it is. */
export async function findCalendarCredential(
  db: Executor,
  kind: CalendarCredentialKind,
  secretHash: string,
): Promise<{ id: string; lastUsedAt: Date | null; user: CalendarAccount } | undefined> {
  const [row] = await db
    .select({ id: calendarCredentials.id, lastUsedAt: calendarCredentials.lastUsedAt, user: account })
    .from(calendarCredentials)
    .innerJoin(users, eq(users.id, calendarCredentials.userId))
    .where(and(eq(calendarCredentials.secretHash, secretHash), eq(calendarCredentials.kind, kind)));
  return row;
}

export async function markCalendarCredentialUsed(db: Executor, id: string, at: Date): Promise<void> {
  await db.update(calendarCredentials).set({ lastUsedAt: at }).where(eq(calendarCredentials.id, id));
}

export interface CalendarCredentialRow {
  id: string;
  kind: CalendarCredentialKind;
  name: string;
  dateCreated: Date;
  lastUsedAt: Date | null;
}

export const listCalendarCredentials = (db: Executor, userId: string): Promise<CalendarCredentialRow[]> =>
  db
    .select({
      id: calendarCredentials.id,
      kind: calendarCredentials.kind,
      name: calendarCredentials.name,
      dateCreated: calendarCredentials.dateCreated,
      lastUsedAt: calendarCredentials.lastUsedAt,
    })
    .from(calendarCredentials)
    .where(eq(calendarCredentials.userId, userId))
    .orderBy(asc(calendarCredentials.dateCreated), asc(calendarCredentials.id));

export async function insertCalendarCredential(
  db: Executor,
  values: { userId: string; kind: CalendarCredentialKind; name: string; secretHash: string },
): Promise<void> {
  await db.insert(calendarCredentials).values({ id: crypto.randomUUID(), ...values });
}

/** Only the owner's own; false when there is no such one. */
export async function deleteCalendarCredential(
  db: Executor,
  userId: string,
  kind: CalendarCredentialKind,
  id?: string,
): Promise<boolean> {
  const gone = await db
    .delete(calendarCredentials)
    .where(
      and(
        eq(calendarCredentials.userId, userId),
        eq(calendarCredentials.kind, kind),
        id === undefined ? undefined : eq(calendarCredentials.id, id),
      ),
    )
    .returning({ id: calendarCredentials.id });
  return gone.length > 0;
}

/** Every app password and the feed link: what a password change takes away. */
export async function deleteCalendarCredentialsOf(db: Executor, userId: string): Promise<void> {
  await db.delete(calendarCredentials).where(eq(calendarCredentials.userId, userId));
}

export async function findCalendarTimeZone(db: Executor, userId: string): Promise<string | undefined> {
  const [row] = await db.select().from(calendarSettings).where(eq(calendarSettings.userId, userId));
  return row?.timeZone;
}

export async function saveCalendarTimeZone(db: Executor, userId: string, timeZone: string): Promise<void> {
  await db
    .insert(calendarSettings)
    .values({ userId, timeZone })
    .onConflictDoUpdate({ target: calendarSettings.userId, set: { timeZone } });
}

/** A meal as one calendar holds it: its row, its URL name, its change number and what an app added. */
export interface MealObjectRow {
  entry: MealEntryRow;
  name: string;
  seq: number;
  uid: string | null;
  extra: string | null;
}

const changesOf = (plan: MealPlanTarget): SQL =>
  'householdId' in plan
    ? eq(mealPlanChanges.householdId, plan.householdId)
    : eq(mealPlanChanges.ownerUserId, plan.ownerUserId);

/** The calendar's highest change number, 0 for none: its ctag and sync-token. */
export async function mealCalendarCtag(db: Executor, plan: MealPlanTarget): Promise<number> {
  const [row] = await db
    .select({ n: max(mealPlanChanges.seq) })
    .from(mealPlanChanges)
    .where(changesOf(plan));
  return Number(row?.n ?? 0);
}

/**
 * The calendar's live objects: all, those with these URL names, or those from `from` to `to` (days,
 * either end open).
 */
export async function listMealObjects(
  db: Executor,
  plan: MealPlanTarget,
  filter: { names?: readonly string[]; from?: string; to?: string } = {},
): Promise<MealObjectRow[]> {
  const { names, from, to } = filter;
  if (names?.length === 0) return [];
  const onPlan =
    'householdId' in plan
      ? eq(mealPlanEntries.householdId, plan.householdId)
      : eq(mealPlanEntries.ownerUserId, plan.ownerUserId);
  const rows = await db
    .select({
      entry: mealPlanEntries,
      name: mealPlanChanges.name,
      seq: mealPlanChanges.seq,
      uid: mealPlanCaldav.uid,
      extra: mealPlanCaldav.extra,
    })
    .from(mealPlanChanges)
    .innerJoin(mealPlanEntries, and(eq(mealPlanEntries.id, mealPlanChanges.entryId), onPlan))
    .leftJoin(mealPlanCaldav, eq(mealPlanCaldav.entryId, mealPlanEntries.id))
    .where(
      and(
        changesOf(plan),
        eq(mealPlanChanges.deleted, false),
        names ? inArray(mealPlanChanges.name, [...names]) : undefined,
        from && to ? between(mealPlanEntries.startDate, from, to) : undefined,
        from && !to ? gt(mealPlanEntries.startDate, from) : undefined,
        to && !from ? lt(mealPlanEntries.startDate, to) : undefined,
      ),
    )
    .orderBy(asc(mealPlanEntries.startDate), asc(mealPlanEntries.id));
  return rows;
}

/** Names changed or removed after `since`, the oldest `limit` of them. */
export const listMealChanges = (
  db: Executor,
  plan: MealPlanTarget,
  since: number,
  limit: number,
): Promise<{ name: string; deleted: boolean; seq: number }[]> =>
  db
    .select({ name: mealPlanChanges.name, deleted: mealPlanChanges.deleted, seq: mealPlanChanges.seq })
    .from(mealPlanChanges)
    .where(and(changesOf(plan), gt(mealPlanChanges.seq, since)))
    .orderBy(asc(mealPlanChanges.seq))
    .limit(limit);

/** The characters of extras a calendar's other live meals hold. */
export async function mealExtrasLength(tx: Executor, plan: MealPlanTarget, except: string): Promise<number> {
  const [row] = await tx
    .select({ n: sql<string>`coalesce(sum(length(${mealPlanCaldav.extra})), 0)` })
    .from(mealPlanChanges)
    .innerJoin(mealPlanCaldav, eq(mealPlanCaldav.entryId, mealPlanChanges.entryId))
    .where(and(changesOf(plan), eq(mealPlanChanges.deleted, false), ne(mealPlanChanges.entryId, except)));
  return Number(row?.n ?? 0);
}

/** The lock the change-log triggers take, so writes to one calendar run one at a time. */
export async function lockMealCalendar(tx: Executor, plan: MealPlanTarget): Promise<void> {
  const key = 'householdId' in plan ? `meals:household:${plan.householdId}` : `meals:user:${plan.ownerUserId}`;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
}

/** Holds the meal's row until the transaction ends. Take it before the calendar lock, as a web edit does. */
export async function lockMealEntry(tx: Executor, id: string): Promise<void> {
  await tx.select({ id: mealPlanEntries.id }).from(mealPlanEntries).where(eq(mealPlanEntries.id, id)).for('update');
}

/** Whether another live meal of this calendar already carries `uid` (its own id when no app chose one). */
export async function mealUidTaken(tx: Executor, plan: MealPlanTarget, uid: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: mealPlanChanges.entryId })
    .from(mealPlanChanges)
    .leftJoin(mealPlanCaldav, eq(mealPlanCaldav.entryId, mealPlanChanges.entryId))
    .where(
      and(
        changesOf(plan),
        eq(mealPlanChanges.deleted, false),
        or(
          eq(mealPlanCaldav.uid, uid),
          and(isNull(mealPlanCaldav.uid), eq(sql`${mealPlanChanges.entryId}::text`, uid)),
        ),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Gives a meal about to be added its URL name: drops removed meals that had it, and logs a tombstone the
 * insert's trigger revives. Call with the calendar locked.
 */
export async function nameMealObject(tx: Executor, plan: MealPlanTarget, entryId: string, name: string): Promise<void> {
  await tx
    .delete(mealPlanChanges)
    .where(
      and(
        changesOf(plan),
        eq(mealPlanChanges.name, name),
        eq(mealPlanChanges.deleted, true),
        ne(mealPlanChanges.entryId, entryId),
      ),
    );
  await tx.insert(mealPlanChanges).values({
    ownerUserId: 'ownerUserId' in plan ? plan.ownerUserId : null,
    householdId: 'householdId' in plan ? plan.householdId : null,
    entryId,
    name,
    deleted: true,
  });
}

export async function saveMealCaldav(db: Executor, entryId: string, uid: string, extra: string | null): Promise<void> {
  await db
    .insert(mealPlanCaldav)
    .values({ entryId, uid, extra })
    .onConflictDoUpdate({ target: mealPlanCaldav.entryId, set: { uid, extra } });
}
