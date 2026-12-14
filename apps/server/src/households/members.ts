// Households and membership (rules in @tanoor/core/households). A household you're not in is "not found"; one
// you are in, but may not change that way, is "forbidden". Every membership change holds the household row, so
// two requests can't both remove the last owner or slip past a limit.
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import {
  canChangeRole,
  canDeleteHousehold,
  canManage,
  canRemove,
  canShareInto,
  HOUSEHOLD_LIMITS,
  type HouseholdRole,
  householdSuccessor,
} from '@tanoor/core/households';
import { type Db, type Executor, repo } from '@tanoor/db';
import { PHOTO_UNAVAILABLE } from '@/recipes/recipes-service';

export const householdNotFound = (): NotFoundError => new NotFoundError('Household not found');
export const notAllowed = (): ForbiddenError => new ForbiddenError("Your role in this household doesn't allow that.");
export const TOO_MANY_HOUSEHOLDS = `You can be in up to ${HOUSEHOLD_LIMITS.householdsPerUser} households.`;
export const FULL = `A household holds up to ${HOUSEHOLD_LIMITS.members} people.`;
const LAST_OWNER = 'Make someone else an owner first.';

/** The household as this user sees it, else not found. */
export async function membershipOf(db: Executor, id: string, userId: string): Promise<repo.HouseholdRow> {
  const [row] = await repo.listHouseholdsOf(db, userId, id);
  if (!row) throw householdNotFound();
  return row;
}

/** Runs `change` with the household held and the caller's membership read under that lock. */
export function inHousehold<T>(
  db: Db,
  id: string,
  userId: string,
  change: (tx: Executor, mine: repo.HouseholdRow) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    if (!(await repo.lockHousehold(tx, id))) throw householdNotFound();
    return change(tx, await membershipOf(tx, id, userId));
  });
}

export const listHouseholds = (db: Db, userId: string): Promise<repo.HouseholdRow[]> =>
  repo.listHouseholdsOf(db, userId);

export async function assertRoomForAnother(db: Executor, userId: string): Promise<void> {
  if ((await repo.listHouseholdsOf(db, userId)).length >= HOUSEHOLD_LIMITS.householdsPerUser) {
    throw new ValidationError(TOO_MANY_HOUSEHOLDS);
  }
}

export async function createHousehold(db: Db, userId: string, name: string): Promise<repo.HouseholdRow> {
  const id = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await assertRoomForAnother(tx, userId);
    await repo.insertHousehold(tx, id, name, userId);
  });
  return membershipOf(db, id, userId);
}

export async function getHousehold(
  db: Db,
  userId: string,
  id: string,
): Promise<repo.HouseholdRow & { members: repo.MemberRow[] }> {
  const mine = await membershipOf(db, id, userId);
  return { ...mine, members: await repo.listMembers(db, id) };
}

export async function updateHousehold(
  db: Db,
  userId: string,
  id: string,
  patch: { name?: string | undefined; image?: string | null | undefined },
): Promise<repo.HouseholdRow> {
  return inHousehold(db, id, userId, async (tx, mine) => {
    if (!canManage(mine.role)) throw notAllowed();
    // Only your own upload: otherwise setting it would open someone else's photo to the household.
    if (patch.image && (await repo.findAsset(tx, patch.image))?.ownerUserId !== userId) {
      throw new ValidationError(PHOTO_UNAVAILABLE);
    }
    await repo.updateHousehold(tx, id, patch);
    return membershipOf(tx, id, userId);
  });
}

export async function deleteHousehold(db: Db, userId: string, id: string): Promise<void> {
  await inHousehold(db, id, userId, async (tx, mine) => {
    if (!canDeleteHousehold(mine.role)) throw notAllowed();
    await repo.deleteHousehold(tx, id);
  });
}

const memberNotFound = (): NotFoundError => new NotFoundError('That person is not in this household');

export async function setRole(db: Db, userId: string, id: string, target: string, role: HouseholdRole): Promise<void> {
  await inHousehold(db, id, userId, async (tx, mine) => {
    const members = await repo.listMembers(tx, id);
    const them = members.find((m) => m.userId === target);
    if (!them) throw memberNotFound();
    if (!canChangeRole(mine.role, them.role, role)) throw notAllowed();
    if (them.role === role) return;
    if (them.role === 'owner' && members.filter((m) => m.role === 'owner').length === 1) {
      throw new ConflictError(LAST_OWNER);
    }
    await repo.setMemberRole(tx, id, target, role);
    // A viewer shares nothing into a household, so what they had shared stops.
    if (!canShareInto(role)) await repo.deleteGrantsByOwner(tx, id, target);
    // What they could invite people as may have just shrunk.
    if (role !== 'owner') await repo.deletePendingInvitesBy(tx, id, target);
  });
}

/** Removes a member, or leaves when `target` is the caller. The last person leaving deletes the household. */
export async function removeMember(db: Db, userId: string, id: string, target: string): Promise<void> {
  await inHousehold(db, id, userId, async (tx, mine) => {
    const members = await repo.listMembers(tx, id);
    const them = members.find((m) => m.userId === target);
    if (!them) throw memberNotFound();
    if (target !== userId && !canRemove(mine.role, them.role)) throw notAllowed();
    if (members.length === 1) return repo.deleteHousehold(tx, id);
    if (them.role === 'owner' && members.filter((m) => m.role === 'owner').length === 1) {
      throw new ConflictError(LAST_OWNER);
    }
    await repo.removeMember(tx, id, target);
    await repo.deleteGrantsByOwner(tx, id, target);
    await repo.deletePendingInvitesBy(tx, id, target);
  });
}

/**
 * Before an account is deleted: each household it leaves keeps an owner (see core's householdSuccessor), and one with
 * nobody else in it goes.
 */
export async function releaseHouseholds(db: Db, userId: string): Promise<void> {
  for (const { id } of await repo.listHouseholdsOf(db, userId)) {
    await db.transaction(async (tx) => {
      if (!(await repo.lockHousehold(tx, id))) return;
      const others = (await repo.listMembers(tx, id)).filter((m) => m.userId !== userId);
      const heir = householdSuccessor(others);
      if (!heir) return repo.deleteHousehold(tx, id);
      if (heir.role !== 'owner') await repo.setMemberRole(tx, id, heir.userId, 'owner');
    });
  }
}
