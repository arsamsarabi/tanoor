// Follows and blocks. Whether a viewer follows a recipe's owner decides who reads a Followers recipe, so the
// SQL fragments here sit beside `grantedTo` in the read rule. They count only while the instance has social on.
import { and, asc, count, desc, eq, or, type SQL, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { instanceSettings, userBlocks, userFollows, users } from '../schema';

const socialOn: SQL = sql`coalesce((select ${instanceSettings.social} from ${instanceSettings} limit 1), false)`;

/** Whether the viewer follows the owner of the recipe in the outer query (the `recipes` table). */
export const followsOwner = (viewerId: string): SQL => sql`(${socialOn} and exists (
  select 1 from ${userFollows} f where f.user_id = ${viewerId} and f.follows_user_id = recipes.owner_user_id))`;

/** Whether `viewerId` follows `ownerId`: what core's canRead takes for a Followers recipe. */
export async function isFollowing(db: Executor, viewerId: string, ownerId: string): Promise<boolean> {
  const res = await db.execute<{ yes: boolean }>(sql`select (${socialOn} and exists (
    select 1 from ${userFollows} where user_id = ${viewerId} and follows_user_id = ${ownerId})) as yes`);
  return res.rows[0]?.yes === true;
}

/** The pair's block, in either direction. */
export async function blockedEitherWay(db: Executor, a: string, b: string): Promise<boolean> {
  const rows = await db
    .select({ n: sql<number>`1` })
    .from(userBlocks)
    .where(
      or(
        and(eq(userBlocks.userId, a), eq(userBlocks.blocksUserId, b)),
        and(eq(userBlocks.userId, b), eq(userBlocks.blocksUserId, a)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Follows `targetId`. False, and nothing written, when either has blocked the other. Idempotent. */
export async function follow(db: Executor, userId: string, targetId: string): Promise<boolean> {
  if (await blockedEitherWay(db, userId, targetId)) return false;
  await db.insert(userFollows).values({ userId, followsUserId: targetId }).onConflictDoNothing();
  return true;
}

export async function unfollow(db: Executor, userId: string, targetId: string): Promise<void> {
  await db.delete(userFollows).where(and(eq(userFollows.userId, userId), eq(userFollows.followsUserId, targetId)));
}

/** Blocks `targetId` and drops any follow between the two. Run it in a transaction. */
export async function block(db: Executor, userId: string, targetId: string): Promise<void> {
  await db.insert(userBlocks).values({ userId, blocksUserId: targetId }).onConflictDoNothing();
  await db
    .delete(userFollows)
    .where(
      or(
        and(eq(userFollows.userId, userId), eq(userFollows.followsUserId, targetId)),
        and(eq(userFollows.userId, targetId), eq(userFollows.followsUserId, userId)),
      ),
    );
}

export async function unblock(db: Executor, userId: string, targetId: string): Promise<void> {
  await db.delete(userBlocks).where(and(eq(userBlocks.userId, userId), eq(userBlocks.blocksUserId, targetId)));
}

/** A page's view of the person looking at it. Only the viewer's own block is ever shown to them. */
export async function relationOf(
  db: Executor,
  viewerId: string,
  targetId: string,
): Promise<{ following: boolean; blocked: boolean }> {
  const [f] = await db
    .select({ n: sql<number>`1` })
    .from(userFollows)
    .where(and(eq(userFollows.userId, viewerId), eq(userFollows.followsUserId, targetId)));
  const [b] = await db
    .select({ n: sql<number>`1` })
    .from(userBlocks)
    .where(and(eq(userBlocks.userId, viewerId), eq(userBlocks.blocksUserId, targetId)));
  return { following: f !== undefined, blocked: b !== undefined };
}

/** Whom the user follows, by public page. A cook whose page is off has no followers, so none appear here. */
export async function listFollowing(db: Executor, userId: string): Promise<{ handle: string; name: string }[]> {
  const rows = await db
    .select({ handle: users.handle, name: users.name })
    .from(userFollows)
    .innerJoin(users, eq(users.id, userFollows.followsUserId))
    .where(eq(userFollows.userId, userId))
    .orderBy(asc(users.name), asc(users.id));
  return rows.flatMap((r) => (r.handle ? [{ handle: r.handle, name: r.name }] : []));
}

/** The newest followers, for the owner's own list. */
export async function listFollowers(
  db: Executor,
  userId: string,
  limit: number,
): Promise<{ id: string; name: string }[]> {
  return db
    .select({ id: users.id, name: users.name })
    .from(userFollows)
    .innerJoin(users, eq(users.id, userFollows.userId))
    .where(eq(userFollows.followsUserId, userId))
    .orderBy(desc(userFollows.dateCreated), asc(users.id))
    .limit(limit);
}

export async function listBlocked(db: Executor, userId: string): Promise<{ id: string; name: string }[]> {
  return db
    .select({ id: users.id, name: users.name })
    .from(userBlocks)
    .innerJoin(users, eq(users.id, userBlocks.blocksUserId))
    .where(eq(userBlocks.userId, userId))
    .orderBy(asc(users.name), asc(users.id));
}

export async function countFollowers(db: Executor, userId: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(userFollows).where(eq(userFollows.followsUserId, userId));
  return row?.n ?? 0;
}

/** A cook who turns their page off has no followers: following needs the page to find them by. */
export async function dropFollowers(db: Executor, userId: string): Promise<void> {
  await db.delete(userFollows).where(eq(userFollows.followsUserId, userId));
}
