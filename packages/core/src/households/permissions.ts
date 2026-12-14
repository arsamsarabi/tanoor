// What a household grant lets each role do. A grant is a schema.org DigitalDocumentPermission (grantee: the
// household) with `permissionType` ReadPermission or WritePermission; `none` has no schema.org term and means
// that role gets nothing. Roles have a default per resource type; a grant stores only the overrides.
//
// Adding a shareable type: RESOURCE_TYPES and the two tables below; a column on resource_grants, in its
// one-resource check and a unique index; in @tanoor/db repo/grants.ts, TARGETS, deleteGrantsByOwner,
// listSharedWith and the type's own read predicate; listHouseholdsForExport; the backup row schema and
// relations; the server's not-found name in households/grants.ts; and the web's links and copy.

import type { HouseholdRole } from './roles';

export const RESOURCE_TYPES = ['recipe', 'collection', 'shoppingList'] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

/** Weakest first. */
export const PERMISSIONS = ['none', 'ReadPermission', 'WritePermission'] as const;
export type Permission = (typeof PERMISSIONS)[number];

export type PermissionOverrides = Partial<Record<HouseholdRole, Permission>>;

const readForAll: Record<HouseholdRole, Permission> = {
  owner: 'ReadPermission',
  admin: 'ReadPermission',
  member: 'ReadPermission',
  viewer: 'ReadPermission',
};

export const DEFAULT_PERMISSIONS: Record<ResourceType, Record<HouseholdRole, Permission>> = {
  recipe: readForAll,
  collection: readForAll,
  // A shared list is shopped from together. A viewer only reads it, whatever a grant says.
  shoppingList: {
    owner: 'WritePermission',
    admin: 'WritePermission',
    member: 'WritePermission',
    viewer: 'ReadPermission',
  },
};

/** What a grant of each type may carry. A recipe is edited by its owner only. */
export const ALLOWED_PERMISSIONS: Record<ResourceType, readonly Permission[]> = {
  recipe: ['none', 'ReadPermission'],
  collection: PERMISSIONS,
  shoppingList: PERMISSIONS,
};

/** The role's permission through one grant. */
export const permissionFor = (type: ResourceType, role: HouseholdRole, overrides: PermissionOverrides): Permission => {
  const permission = overrides[role] ?? DEFAULT_PERMISSIONS[type][role];
  return type === 'shoppingList' && role === 'viewer' && permission === 'WritePermission'
    ? 'ReadPermission'
    : permission;
};

/** Grants add up: the strongest wins. */
export const strongest = (permissions: readonly Permission[]): Permission =>
  PERMISSIONS[Math.max(0, ...permissions.map((p) => PERMISSIONS.indexOf(p)))] ?? 'none';
