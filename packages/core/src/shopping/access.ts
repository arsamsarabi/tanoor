// Who may see or change a shopping list: the one place that decides it, household grants included.
import { type HouseholdRole, type PermissionOverrides, permissionFor, strongest } from '../households';

/** `edit` covers the items (add, change, tick, remove); `manage` covers the list itself (rename, delete). */
export type ShoppingListAction = 'view' | 'edit' | 'manage';

/** One grant of the list that reaches the viewer: their role in that household, and its overrides. */
export interface ShoppingListGrant {
  role: HouseholdRole;
  permissions: PermissionOverrides;
}

const OWNER: readonly ShoppingListAction[] = ['view', 'edit', 'manage'];
const SHARED = { none: [], ReadPermission: ['view'], WritePermission: ['view', 'edit'] } as const;

export function shoppingListActions(
  list: { ownerUserId: string },
  viewerUserId: string,
  grants: readonly ShoppingListGrant[] = [],
): readonly ShoppingListAction[] {
  if (list.ownerUserId === viewerUserId) return OWNER;
  return SHARED[strongest(grants.map((g) => permissionFor('shoppingList', g.role, g.permissions)))];
}
