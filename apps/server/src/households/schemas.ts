// The household API's shapes. A Household follows schema.org Organization (`member`, each with an
// OrganizationRole's `roleName`); a grant follows DigitalDocumentPermission (`permissionType`). Invites have
// no schema.org term beyond InviteAction, whose shape describes the act rather than a redeemable code.
import { z } from '@hono/zod-openapi';
import { HOUSEHOLD_LIMITS, HOUSEHOLD_ROLES, PERMISSIONS, RESOURCE_TYPES } from '@tanoor/core/households';

const roleName = z.enum(HOUSEHOLD_ROLES);
const permission = z.enum(PERMISSIONS);
const id = z.guid();
const dateTime = z.iso.datetime();

export const PermissionOverridesSchema = z
  .object({
    owner: permission.optional(),
    admin: permission.optional(),
    member: permission.optional(),
    viewer: permission.optional(),
  })
  .strict()
  .openapi('PermissionOverrides');

export const HouseholdSchema = z
  .object({ id, name: z.string(), image: z.string().nullable(), roleName, memberCount: z.number().int() })
  .openapi('Household');

export const HouseholdDetail = HouseholdSchema.extend({
  member: z.array(z.object({ id: z.string(), name: z.string(), roleName, dateJoined: dateTime })),
}).openapi('HouseholdDetail');

export const HouseholdInput = z
  .object({ name: z.string().trim().min(1, 'Give the household a name.').max(HOUSEHOLD_LIMITS.name) })
  .openapi('HouseholdInput');

/** What an owner or admin may change; `image` is one of their own uploads, or null to remove it. */
export const HouseholdPatch = HouseholdInput.partial()
  .extend({ image: z.guid().nullable().optional() })
  .strict()
  .openapi('HouseholdPatch');

export const MemberInput = z.object({ roleName }).openapi('HouseholdMemberInput');

export const HouseholdInvite = z
  .object({ id, roleName, email: z.string().nullable(), expires: dateTime, dateCreated: dateTime })
  .openapi('HouseholdInvite');

export const HouseholdInviteInput = z
  .object({ roleName, email: z.email().max(254).optional() })
  .openapi('HouseholdInviteInput');

export const CreatedHouseholdInvite = z
  .object({ invite: HouseholdInvite, code: z.string(), url: z.string(), emailed: z.boolean() })
  .openapi('CreatedHouseholdInvite');

export const AcceptInput = z.object({ code: z.string().min(1).max(64) }).openapi('AcceptHouseholdInvite');

export const SharedResourceSchema = z
  .object({
    resourceType: z.enum(RESOURCE_TYPES),
    resourceId: id,
    name: z.string(),
    ownerName: z.string(),
    isOwner: z.boolean(),
    /** A shopping list that is a pantry: it is worded as one. */
    isPantry: z.boolean(),
    permissionType: permission,
    permissions: PermissionOverridesSchema,
  })
  .openapi('SharedResource');

export const SharedPage = z
  .object({ items: z.array(SharedResourceSchema), nextOffset: z.number().int().nullable() })
  .openapi('SharedResourcePage');
export const SharedQuery = z.object({ offset: z.coerce.number().int().min(0).max(100_000).default(0) });

export const ResourceGrant = z
  .object({ householdId: id, permissions: PermissionOverridesSchema })
  .openapi('ResourceGrant');
export const GrantInput = z.object({ permissions: PermissionOverridesSchema.default({}) }).openapi('GrantInput');

export const HouseholdId = z.object({ id });
export const MemberParams = z.object({ id, userId: z.string().min(1).max(64) });
export const InviteParams = z.object({ id, inviteId: id });
export const ResourceParams = z.object({ resourceType: z.enum(RESOURCE_TYPES), resourceId: id });
export const GrantParams = ResourceParams.extend({ id });
