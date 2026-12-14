// Shopping list rules on top of the repository. Every read and write of one list goes through `allowed`.
import type { z } from '@hono/zod-openapi';
import { ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import { type ShoppingListAction, shoppingListActions } from '@tanoor/core/shopping';
import { type Db, repo } from '@tanoor/db';
import {
  SHOPPING_LIMITS,
  type ShoppingItem,
  type ShoppingItemInput,
  type ShoppingItemPatch,
  type ShoppingList,
  type ShoppingListSummary,
} from './schemas';

type Item = z.infer<typeof ShoppingItem>;
type List = z.infer<typeof ShoppingList>;
type Summary = z.infer<typeof ShoppingListSummary>;

const listNotFound = (): NotFoundError => new NotFoundError('shopping list not found');
const itemNotFound = (): NotFoundError => new NotFoundError('item not found');

type Allowed = repo.OwnedShoppingListRow & { actions: readonly ShoppingListAction[] };

/** The list, if the user may do `action` to it. One they cannot even view does not exist, as with recipes. */
async function allowed(db: Db, userId: string, id: string, action: ShoppingListAction): Promise<Allowed> {
  const row = await repo.findShoppingList(db, id);
  if (!row) throw listNotFound();
  const grants = row.ownerUserId === userId ? [] : await repo.shoppingListGrantsFor(db, id, userId);
  const actions = shoppingListActions(row, userId, grants);
  if (!actions.includes('view')) throw listNotFound();
  if (!actions.includes(action)) throw new ForbiddenError('You may not change this list.');
  return { ...row, actions };
}

const itemView = (r: repo.ShoppingListItemRow): Item => ({
  id: r.id,
  name: r.name,
  quantity: r.quantity,
  unitText: r.unitText,
  checked: r.checked,
});

const listView = async (db: Db, row: Allowed): Promise<List> => ({
  id: row.id,
  name: row.name,
  dateCreated: row.dateCreated.toISOString(),
  isOwner: row.actions.includes('manage'),
  ownerName: row.ownerName,
  canEdit: row.actions.includes('edit'),
  itemListElement: (await repo.listShoppingListItems(db, row.id)).map(itemView),
});

export async function listLists(db: Db, userId: string): Promise<Summary[]> {
  return (await repo.listShoppingLists(db, userId)).map((r) => ({
    id: r.id,
    name: r.name,
    dateCreated: r.dateCreated.toISOString(),
    isOwner: r.ownerUserId === userId,
    ownerName: r.ownerName,
    itemCount: r.itemCount,
    uncheckedCount: r.uncheckedCount,
  }));
}

export async function createList(db: Db, userId: string, name: string): Promise<List> {
  if ((await repo.countShoppingLists(db, userId)) >= SHOPPING_LIMITS.lists) {
    throw new ValidationError(`You can have up to ${SHOPPING_LIMITS.lists} shopping lists.`);
  }
  const { id } = await repo.insertShoppingList(db, userId, name);
  return getList(db, userId, id);
}

export async function getList(db: Db, userId: string, id: string): Promise<List> {
  return listView(db, await allowed(db, userId, id, 'view'));
}

export async function renameList(db: Db, userId: string, id: string, name: string): Promise<List> {
  const row = await allowed(db, userId, id, 'manage');
  await repo.renameShoppingList(db, id, name);
  return listView(db, { ...row, name });
}

export async function deleteList(db: Db, userId: string, id: string): Promise<void> {
  await allowed(db, userId, id, 'manage');
  await repo.deleteShoppingList(db, id);
}

export async function addItem(
  db: Db,
  userId: string,
  listId: string,
  input: z.infer<typeof ShoppingItemInput>,
): Promise<Item> {
  await allowed(db, userId, listId, 'edit');
  if ((await repo.countShoppingListItems(db, listId)) >= SHOPPING_LIMITS.items) {
    throw new ValidationError(`A list can hold up to ${SHOPPING_LIMITS.items} items.`);
  }
  return itemView(await repo.insertShoppingListItem(db, listId, input));
}

export async function changeItem(
  db: Db,
  userId: string,
  listId: string,
  itemId: string,
  patch: z.infer<typeof ShoppingItemPatch>,
): Promise<Item> {
  await allowed(db, userId, listId, 'edit');
  const row = await repo.updateShoppingListItem(db, listId, itemId, patch);
  if (!row) throw itemNotFound();
  return itemView(row);
}

export async function removeItem(db: Db, userId: string, listId: string, itemId: string): Promise<void> {
  await allowed(db, userId, listId, 'edit');
  if (!(await repo.deleteShoppingListItem(db, listId, itemId))) throw itemNotFound();
}
