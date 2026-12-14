// What the server needs to know about accounts outside Better Auth.
import { and, asc, eq, ne } from 'drizzle-orm';
import type { Executor } from '../client';
import { users } from '../schema';

export const countUsers = (db: Executor): Promise<number> => db.$count(users);

export async function findUserRole(db: Executor, userId: string): Promise<string | undefined> {
  const [row] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return row?.role;
}

/**
 * Two first sign-ups racing on an empty instance can both become admin. Keeps the earliest and
 * demotes `userId` when another admin was made first. True when it demoted.
 */
export async function demoteIfAdminTaken(db: Executor, userId: string): Promise<boolean> {
  const [first] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'admin'))
    .orderBy(asc(users.createdAt), asc(users.id))
    .limit(1);
  if (!first || first.id === userId) return false;
  const demoted = await db
    .update(users)
    .set({ role: 'user' })
    .where(and(eq(users.id, userId), ne(users.id, first.id), eq(users.role, 'admin')))
    .returning({ id: users.id });
  return demoted.length > 0;
}

/** The account's display name, for schema.org author; undefined when there is no such account. */
export async function findUserName(db: Executor, userId: string): Promise<string | undefined> {
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId));
  return row?.name;
}

export async function isWelcomeDone(db: Executor, userId: string): Promise<boolean> {
  const [row] = await db.select({ done: users.welcomeDone }).from(users).where(eq(users.id, userId));
  return row?.done ?? false;
}

export async function setWelcomeDone(db: Executor, userId: string, done: boolean): Promise<void> {
  await db.update(users).set({ welcomeDone: done }).where(eq(users.id, userId));
}

export interface Profile {
  name: string;
  bio: string;
  /** The account's photo, a media id; Better Auth calls the column `image`. */
  image: string | null;
}

export async function findProfile(db: Executor, userId: string): Promise<Profile | undefined> {
  const [row] = await db
    .select({ name: users.name, bio: users.bio, image: users.image })
    .from(users)
    .where(eq(users.id, userId));
  return row;
}

export async function updateProfile(db: Executor, userId: string, patch: Partial<Profile>): Promise<void> {
  if (Object.keys(patch).length === 0) return;
  await db.update(users).set(patch).where(eq(users.id, userId));
}
