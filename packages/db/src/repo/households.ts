// Households, their members and invites. Thin data access: who may do what is the server service's rule.
import { HOUSEHOLD_LIMITS, type HouseholdRole } from '@tanoor/core/households';
import { and, asc, count, desc, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Db, Executor } from '../client';
import { householdInvites, householdMembers, households, users } from '../schema';

export interface HouseholdRow {
  id: string;
  name: string;
  image: string | null;
  /** The asking user's role in it. */
  role: HouseholdRole;
  memberCount: number;
}

export interface MemberRow {
  userId: string;
  name: string;
  role: HouseholdRole;
  dateJoined: Date;
}

const memberCount: ReturnType<typeof sql<number>> =
  sql<number>`(select count(*)::int from household_members c where c.household_id = households.id)`;

/** The user's households, A to Z; with `id`, only that one. Empty when they are not a member. */
export async function listHouseholdsOf(db: Executor, userId: string, id?: string): Promise<HouseholdRow[]> {
  return db
    .select({
      id: households.id,
      name: households.name,
      image: households.image,
      role: householdMembers.role,
      memberCount,
    })
    .from(householdMembers)
    .innerJoin(households, eq(households.id, householdMembers.householdId))
    .where(and(eq(householdMembers.userId, userId), id ? eq(households.id, id) : undefined))
    .orderBy(asc(sql`lower(${households.name})`), asc(households.id));
}

/** Call inside a transaction. */
export async function insertHousehold(tx: Executor, id: string, name: string, ownerId: string): Promise<void> {
  await tx.insert(households).values({ id, name });
  await tx.insert(householdMembers).values({ householdId: id, userId: ownerId, role: 'owner' });
}

/** Holds the household (`FOR UPDATE`) so membership changes can't race. False when there is none. */
export async function lockHousehold(tx: Executor, id: string): Promise<boolean> {
  return (
    (await tx.select({ id: households.id }).from(households).where(eq(households.id, id)).for('update')).length > 0
  );
}

export async function updateHousehold(
  db: Executor,
  id: string,
  values: { name?: string | undefined; image?: string | null | undefined },
): Promise<void> {
  if (values.name === undefined && values.image === undefined) return;
  await db.update(households).set(values).where(eq(households.id, id));
}

/** True when the asset is the picture of a household this user is in. */
export async function isHouseholdPictureFor(db: Executor, assetId: string, userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: households.id })
    .from(households)
    .innerJoin(householdMembers, eq(householdMembers.householdId, households.id))
    .where(and(eq(households.image, assetId), eq(householdMembers.userId, userId)))
    .limit(1);
  return rows.length > 0;
}

/** Members, invites and grants go with it. */
export async function deleteHousehold(db: Executor, id: string): Promise<void> {
  await db.delete(households).where(eq(households.id, id));
}

export async function listMembers(db: Executor, householdId: string): Promise<MemberRow[]> {
  return db
    .select({
      userId: householdMembers.userId,
      name: users.name,
      role: householdMembers.role,
      dateJoined: householdMembers.dateJoined,
    })
    .from(householdMembers)
    .innerJoin(users, eq(users.id, householdMembers.userId))
    .where(eq(householdMembers.householdId, householdId))
    .orderBy(asc(householdMembers.dateJoined), asc(householdMembers.userId));
}

const memberIs = (householdId: string, userId: string): ReturnType<typeof and> =>
  and(eq(householdMembers.householdId, householdId), eq(householdMembers.userId, userId));

/** False when they were already a member. */
export async function addMember(
  db: Executor,
  householdId: string,
  userId: string,
  role: HouseholdRole,
): Promise<boolean> {
  const added = await db
    .insert(householdMembers)
    .values({ householdId, userId, role })
    .onConflictDoNothing()
    .returning({ userId: householdMembers.userId });
  return added.length > 0;
}

export async function setMemberRole(
  db: Executor,
  householdId: string,
  userId: string,
  role: HouseholdRole,
): Promise<void> {
  await db.update(householdMembers).set({ role }).where(memberIs(householdId, userId));
}

export async function removeMember(db: Executor, householdId: string, userId: string): Promise<void> {
  await db.delete(householdMembers).where(memberIs(householdId, userId));
}

export type HouseholdInviteRow = Omit<typeof householdInvites.$inferSelect, 'codeHash'>;

export async function insertHouseholdInvite(
  db: Executor,
  values: typeof householdInvites.$inferInsert,
): Promise<HouseholdInviteRow> {
  const [row] = await db.insert(householdInvites).values(values).returning();
  if (!row) throw new Error('insert returned nothing');
  const { codeHash: _c, ...rest } = row;
  return rest;
}

const pending = (householdId: string): ReturnType<typeof and> =>
  and(
    eq(householdInvites.householdId, householdId),
    isNull(householdInvites.usedAt),
    gt(householdInvites.expiresAt, sql`now()`),
  );

/** Unused and unexpired, newest first. */
export async function listPendingHouseholdInvites(db: Executor, householdId: string): Promise<HouseholdInviteRow[]> {
  const { codeHash: _c, ...columns } = householdInvites;
  return db
    .select({
      id: columns.id,
      householdId: columns.householdId,
      createdBy: columns.createdBy,
      role: columns.role,
      email: columns.email,
      expiresAt: columns.expiresAt,
      usedAt: columns.usedAt,
      usedBy: columns.usedBy,
      dateCreated: columns.dateCreated,
    })
    .from(householdInvites)
    .where(pending(householdId))
    .orderBy(desc(householdInvites.dateCreated));
}

export async function countPendingHouseholdInvites(db: Executor, householdId: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(householdInvites).where(pending(householdId));
  return row?.n ?? 0;
}

export async function deleteHouseholdInvite(db: Executor, householdId: string, id: string): Promise<boolean> {
  const gone = await db
    .delete(householdInvites)
    .where(and(eq(householdInvites.householdId, householdId), eq(householdInvites.id, id)))
    .returning({ id: householdInvites.id });
  return gone.length > 0;
}

/** Drops the invites this person made and nobody has used, as they lose the right to invite. */
export async function deletePendingInvitesBy(db: Executor, householdId: string, userId: string): Promise<void> {
  await db
    .delete(householdInvites)
    .where(
      and(
        eq(householdInvites.householdId, householdId),
        eq(householdInvites.createdBy, userId),
        isNull(householdInvites.usedAt),
      ),
    );
}

const usable = (codeHash: string): ReturnType<typeof and> =>
  and(
    eq(householdInvites.codeHash, codeHash),
    isNull(householdInvites.usedAt),
    gt(householdInvites.expiresAt, sql`now()`),
  );

/** The household a still-usable code is for. */
export async function findUsableHouseholdInvite(
  db: Executor,
  codeHash: string,
): Promise<{ householdId: string } | undefined> {
  const [row] = await db
    .select({ householdId: householdInvites.householdId })
    .from(householdInvites)
    .where(usable(codeHash));
  return row;
}

/**
 * Marks a usable code as used, in one statement so two people can't share it. With `adminOnly`, only an invite
 * the instance admin made qualifies: that is what may admit a new account on an invite-only instance.
 */
export async function claimHouseholdInvite(
  db: Executor,
  codeHash: string,
  opts: { adminOnly?: boolean } = {},
): Promise<{ householdId: string; role: HouseholdRole } | undefined> {
  const [row] = await db
    .update(householdInvites)
    .set({ usedAt: sql`now()` })
    .where(
      and(
        usable(codeHash),
        opts.adminOnly
          ? sql`exists (select 1 from users u where u.id = ${householdInvites.createdBy} and u.role = 'admin')`
          : undefined,
      ),
    )
    .returning({ householdId: householdInvites.householdId, role: householdInvites.role });
  return row;
}

export async function recordHouseholdInviteUser(db: Executor, codeHash: string, userId: string): Promise<void> {
  await db
    .update(householdInvites)
    .set({ usedBy: userId })
    .where(and(eq(householdInvites.codeHash, codeHash), isNull(householdInvites.usedBy)));
}

/** A sign-up claimed the code before the account existed; this makes the new account the member. */
// The claim already refused a full household; this catches a household that filled up in between, and then the
// account exists without the membership.
export async function joinByClaimedInvite(db: Db, codeHash: string, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const found = await tx
      .select({ householdId: householdInvites.householdId })
      .from(householdInvites)
      .where(eq(householdInvites.codeHash, codeHash));
    if (!found[0] || !(await lockHousehold(tx, found[0].householdId))) return;
    if ((await listMembers(tx, found[0].householdId)).length >= HOUSEHOLD_LIMITS.members) return;
    const [row] = await tx
      .update(householdInvites)
      .set({ usedBy: userId })
      .where(
        and(
          eq(householdInvites.codeHash, codeHash),
          isNotNull(householdInvites.usedAt),
          isNull(householdInvites.usedBy),
        ),
      )
      .returning({ householdId: householdInvites.householdId, role: householdInvites.role });
    if (row) await addMember(tx, row.householdId, userId, row.role);
  });
}

/** For the personal export: the user's households and which of their own things they shared with each. */
export async function listHouseholdsForExport(
  db: Executor,
  userId: string,
): Promise<
  {
    name: string;
    roleName: HouseholdRole;
    dateJoined: Date;
    sharedRecipes: string[];
    sharedCollections: string[];
    sharedShoppingLists: string[];
  }[]
> {
  const mine = await db
    .select({
      id: households.id,
      name: households.name,
      roleName: householdMembers.role,
      dateJoined: householdMembers.dateJoined,
    })
    .from(householdMembers)
    .innerJoin(households, eq(households.id, householdMembers.householdId))
    .where(eq(householdMembers.userId, userId))
    .orderBy(asc(householdMembers.dateJoined), asc(households.id));
  const shared = await db.execute<{
    householdId: string;
    recipeId: string | null;
    collection: string | null;
    shoppingList: string | null;
  }>(sql`
    select g.household_id as "householdId", r.id as "recipeId", c.name as collection, l.name as "shoppingList"
    from resource_grants g
    left join recipes r on r.id = g.recipe_id
    left join collections c on c.id = g.collection_id
    left join shopping_lists l on l.id = g.shopping_list_id
    where r.owner_user_id = ${userId} or c.owner_user_id = ${userId} or l.owner_user_id = ${userId}
    order by g.date_created, g.id`);
  return mine.map(({ id, ...h }) => ({
    ...h,
    sharedRecipes: shared.rows.filter((s) => s.householdId === id && s.recipeId).map((s) => s.recipeId as string),
    sharedCollections: shared.rows
      .filter((s) => s.householdId === id && s.collection !== null)
      .map((s) => s.collection as string),
    sharedShoppingLists: shared.rows
      .filter((s) => s.householdId === id && s.shoppingList !== null)
      .map((s) => s.shoppingList as string),
  }));
}
