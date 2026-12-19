// What the server needs to know about accounts outside Better Auth.
import { and, asc, eq, isNotNull, ne, or } from 'drizzle-orm';
import type { Executor } from '../client';
import { accounts, passkeys, users } from '../schema';
import { dropFollowers } from './social';

export const countUsers = (db: Executor): Promise<number> => db.$count(users);

export async function findUserRole(db: Executor, userId: string): Promise<string | undefined> {
  const [row] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return row?.role;
}

/**
 * How many ways someone has to sign in, not counting the passkey or linked account being removed:
 * a password, each linked provider, each other passkey. Removing the last one would lock them out.
 */
export async function countOtherSignInMethods(
  db: Executor,
  userId: string,
  except: { passkeyId?: string; accountId?: string } = {},
): Promise<number> {
  const [linked, keys] = await Promise.all([
    db.$count(
      accounts,
      and(
        eq(accounts.userId, userId),
        or(ne(accounts.providerId, 'credential'), isNotNull(accounts.password)),
        except.accountId ? ne(accounts.id, except.accountId) : undefined,
      ),
    ),
    db.$count(
      passkeys,
      and(eq(passkeys.userId, userId), except.passkeyId ? ne(passkeys.id, except.passkeyId) : undefined),
    ),
  ]);
  return linked + keys;
}

/** Which user owns this passkey, if any. */
export async function findPasskeyOwner(db: Executor, credentialId: string): Promise<string | undefined> {
  const [row] = await db
    .select({ userId: passkeys.userId })
    .from(passkeys)
    .where(eq(passkeys.credentialID, credentialId));
  return row?.userId;
}

/** Two first sign-ups racing on an empty instance can both become admin. Keeps the earliest and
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
  /** The cook's public address, unique across the instance; null until chosen. */
  handle: string | null;
  /** Whether the page at /u/<handle> is on. */
  profilePublic: boolean;
}

export async function findProfile(db: Executor, userId: string): Promise<Profile | undefined> {
  const [row] = await db
    .select({
      name: users.name,
      bio: users.bio,
      image: users.image,
      handle: users.handle,
      profilePublic: users.profilePublic,
    })
    .from(users)
    .where(eq(users.id, userId));
  return row;
}

/** Postgres refuses a second row with the same unique value: Drizzle wraps the driver error, so look one level down. */
const isUniqueViolation = (e: unknown): boolean =>
  [e, (e as { cause?: unknown } | null)?.cause].some((x) => (x as { code?: string } | null)?.code === '23505');

/** Saves the fields given. 'handle-taken' when another account already owns that handle; nothing is saved then. */
export async function updateProfile(
  db: Executor,
  userId: string,
  patch: Partial<Profile>,
): Promise<'saved' | 'handle-taken'> {
  if (Object.keys(patch).length === 0) return 'saved';
  try {
    await db.update(users).set(patch).where(eq(users.id, userId));
    // Following needs the page to find a cook by, so turning it off ends the follows.
    if (patch.profilePublic === false) await dropFollowers(db, userId);
    return 'saved';
  } catch (e) {
    if (isUniqueViolation(e)) return 'handle-taken';
    throw e;
  }
}

/** What a visitor may see of a cook: only when the owner turned the page on, never for a banned account. */
export interface PublicProfile {
  userId: string;
  handle: string;
  name: string;
  bio: string;
  image: string | null;
}

export async function findPublicProfile(db: Executor, handle: string): Promise<PublicProfile | undefined> {
  const [row] = await db
    .select({ userId: users.id, handle: users.handle, name: users.name, bio: users.bio, image: users.image })
    .from(users)
    .where(and(eq(users.handle, handle), eq(users.profilePublic, true), eq(users.banned, false)));
  return row?.handle ? { ...row, handle: row.handle } : undefined;
}

/** Whether `assetId` is the photo of a cook whose public page is on: anyone who can open the page may see it. */
export async function isPublicProfilePicture(db: Executor, assetId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.image, assetId), eq(users.profilePublic, true), eq(users.banned, false)))
    .limit(1);
  return row !== undefined;
}

/** The name on a recipe and, when the cook's public page is on, its address to link to. */
export async function findAuthor(
  db: Executor,
  userId: string,
): Promise<{ name: string; handle: string | null } | undefined> {
  const [row] = await db
    .select({ name: users.name, handle: users.handle, profilePublic: users.profilePublic, banned: users.banned })
    .from(users)
    .where(eq(users.id, userId));
  return row && { name: row.name, handle: row.profilePublic && !row.banned ? row.handle : null };
}
