// Household roles and who may do what to whom. A household is a schema.org Organization; a membership is an
// OrganizationRole, whose `roleName` is one of these.

export const HOUSEHOLD_ROLES = ['owner', 'admin', 'member', 'viewer'] as const;
export type HouseholdRole = (typeof HOUSEHOLD_ROLES)[number];

export const HOUSEHOLD_LIMITS = {
  name: 60,
  /** Households one user belongs to. */
  householdsPerUser: 20,
  members: 50,
  /** Unused, unexpired invites per household. */
  pendingInvites: 20,
} as const;

/** Invite, list and revoke invites; rename the household; see the Admin column of these rules. */
export const canManage = (actor: HouseholdRole): boolean => actor === 'owner' || actor === 'admin';

/** Ownership is given by changing a member's role, never by an invite. */
export function canInviteAs(actor: HouseholdRole, invited: HouseholdRole): boolean {
  if (actor === 'owner') return invited !== 'owner';
  return actor === 'admin' && (invited === 'member' || invited === 'viewer');
}

const junior = (role: HouseholdRole): boolean => role === 'member' || role === 'viewer';

/** An owner sets any role; an admin moves members and viewers between those two. */
export const canChangeRole = (actor: HouseholdRole, from: HouseholdRole, to: HouseholdRole): boolean =>
  actor === 'owner' || (actor === 'admin' && junior(from) && junior(to));

/** Removing someone else. Leaving is always allowed, except for the last owner. */
export const canRemove = (actor: HouseholdRole, target: HouseholdRole): boolean =>
  actor === 'owner' || (actor === 'admin' && junior(target));

export const canDeleteHousehold = (actor: HouseholdRole): boolean => actor === 'owner';

/** A viewer is read-only in the household, so shares nothing into it. */
export const canShareInto = (actor: HouseholdRole): boolean => actor !== 'viewer';

/**
 * Who takes over a household its only owner can no longer run: an owner if there is one, else the
 * longest-standing admin, then member, then viewer. `members` come longest-standing first.
 */
export const householdSuccessor = <M extends { role: HouseholdRole }>(members: readonly M[]): M | undefined =>
  HOUSEHOLD_ROLES.flatMap((role) => members.filter((m) => m.role === role))[0];
