// Who may see or change a shopping list: the one place that decides it, so household grants can plug in here.

/** `edit` covers the items (add, change, tick, remove); `manage` covers the list itself (rename, delete). */
export type ShoppingListAction = 'view' | 'edit' | 'manage';

const OWNER: readonly ShoppingListAction[] = ['view', 'edit', 'manage'];

export function shoppingListActions(
  list: { ownerUserId: string },
  viewerUserId: string,
): readonly ShoppingListAction[] {
  return list.ownerUserId === viewerUserId ? OWNER : [];
}
