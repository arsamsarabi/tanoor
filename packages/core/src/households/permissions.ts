// What a household grant lets each role do. A grant is a schema.org DigitalDocumentPermission (grantee: the
// household) with `permissionType` ReadPermission or WritePermission; `none` has no schema.org term and means
// that role gets nothing. Roles have a default per resource type; a grant stores only the overrides.
//
// A new shareable type is one entry in RESOURCE_TYPES and its two tables below, a column on
// resource_grants, and its queries in @tanoor/db's repo/grants.ts.

import type { HouseholdRole } from './roles';

export const RESOURCE_TYPES = ['recipe', 'collection'] as const;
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
};

/** What a grant of each type may carry. A recipe is edited by its owner only. */
export const ALLOWED_PERMISSIONS: Record<ResourceType, readonly Permission[]> = {
  recipe: ['none', 'ReadPermission'],
  collection: PERMISSIONS,
};

/** The role's permission through one grant. */
export const permissionFor = (type: ResourceType, role: HouseholdRole, overrides: PermissionOverrides): Permission =>
  overrides[role] ?? DEFAULT_PERMISSIONS[type][role];

/** Grants add up: the strongest wins. */
export const strongest = (permissions: readonly Permission[]): Permission =>
  PERMISSIONS[Math.max(0, ...permissions.map((p) => PERMISSIONS.indexOf(p)))] ?? 'none';
