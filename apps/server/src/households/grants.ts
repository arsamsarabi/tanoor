// Sharing one's own recipes, collections and shopping lists with a household. Only the resource's owner creates, changes or
// revokes a grant; what it then lets each role read is decided in @tanoor/core and @tanoor/db's grants repo.
import { NotFoundError, ValidationError } from '@tanoor/core/errors';
import {
  ALLOWED_PERMISSIONS,
  canShareInto,
  HOUSEHOLD_ROLES,
  type Permission,
  type PermissionOverrides,
  permissionFor,
  type ResourceType,
} from '@tanoor/core/households';
import { type Db, repo } from '@tanoor/db';
import { inHousehold, membershipOf, notAllowed } from './members';

const NOT_FOUND: Record<ResourceType, string> = {
  recipe: 'Recipe not found',
  collection: 'collection not found',
  shoppingList: 'shopping list not found',
};
const notFound = (type: ResourceType): NotFoundError => new NotFoundError(NOT_FOUND[type]);

/** Someone else's resource looks the same as one that doesn't exist. */
async function assertOwns(db: Db, userId: string, type: ResourceType, id: string): Promise<void> {
  if ((await repo.findResourceOwner(db, type, id)) !== userId) throw notFound(type);
}

export async function listGrants(
  db: Db,
  userId: string,
  type: ResourceType,
  resourceId: string,
): Promise<{ householdId: string; permissions: PermissionOverrides }[]> {
  await assertOwns(db, userId, type, resourceId);
  return repo.listGrantsOf(db, type, resourceId);
}

export async function grant(
  db: Db,
  userId: string,
  householdId: string,
  type: ResourceType,
  resourceId: string,
  permissions: PermissionOverrides,
): Promise<void> {
  const refused = HOUSEHOLD_ROLES.find((r) => permissions[r] && !ALLOWED_PERMISSIONS[type].includes(permissions[r]));
  if (refused) throw new ValidationError(`A ${type} can't be shared with ${permissions[refused]}.`);
  if (type === 'shoppingList' && permissions.viewer === 'WritePermission') {
    throw new ValidationError('A viewer can only read a shared shopping list.');
  }
  await assertOwns(db, userId, type, resourceId);
  await inHousehold(db, householdId, userId, async (tx, mine) => {
    if (!canShareInto(mine.role)) throw notAllowed();
    await repo.upsertGrant(tx, householdId, type, resourceId, permissions);
  });
}

export async function revokeGrant(
  db: Db,
  userId: string,
  householdId: string,
  type: ResourceType,
  resourceId: string,
): Promise<void> {
  await assertOwns(db, userId, type, resourceId);
  if (!(await repo.deleteGrant(db, householdId, type, resourceId))) throw new NotFoundError('Not shared with them');
}

export interface SharedResource {
  resourceType: ResourceType;
  resourceId: string;
  name: string;
  ownerName: string;
  isOwner: boolean;
  /** What the asking member may do with it through this household. */
  permissionType: Permission;
  /** The grant's overrides, shown to the resource's owner only. */
  permissions: PermissionOverrides;
}

/** What is shared with the household that the asking member may see, and everything they shared themselves. */
export async function listShared(db: Db, userId: string, householdId: string): Promise<SharedResource[]> {
  const { role } = await membershipOf(db, householdId, userId);
  const rows = await repo.listSharedWith(db, householdId);
  return rows.flatMap((r) => {
    const isOwner = r.ownerUserId === userId;
    const permissionType: Permission = isOwner ? 'WritePermission' : permissionFor(r.resourceType, role, r.permissions);
    if (!isOwner && (r.hidden || permissionType === 'none')) return [];
    const { resourceType, resourceId, name, ownerName } = r;
    const permissions = isOwner ? r.permissions : {};
    return [{ resourceType, resourceId, name, ownerName, isOwner, permissionType, permissions }];
  });
}
