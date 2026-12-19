// Shopping list rules on top of the repository. Every read and write of one list goes through `allowed`.
import type { z } from '@hono/zod-openapi';
import { ForbiddenError, NotFoundError, ValidationError } from '@tanoor/core/errors';
import {
  onHandMatcher,
  PANTRY_SOON_DAYS,
  pantryMatcher,
  type ShoppingListAction,
  shoppingListActions,
} from '@tanoor/core/shopping';
import { type Db, repo } from '@tanoor/db';
import {
  type Expiring,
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

type OnHand = ReturnType<typeof pantryMatcher>;

/** Marks come from every pantry the viewer can see, whoever owns the list. A pantry itself has none. */
const onHandFor = async (db: Db, userId: string, list: { kind: List['kind'] }): Promise<OnHand> =>
  list.kind === 'pantry' ? (): null => null : pantryMatcher(await repo.listPantryThings(db, userId));

const itemView = (r: repo.ShoppingListItemRow, onHand: OnHand): Item => {
  const have = r.checked ? null : onHand(r.name);
  return {
    id: r.id,
    name: r.name,
    quantity: r.quantity,
    unitText: r.unitText,
    checked: r.checked,
    expires: r.expires,
    location: r.location,
    description: r.description,
    image: r.image,
    onHand: have !== null,
    onHandExpires: have?.expires ?? null,
  };
};

const listView = async (db: Db, userId: string, row: Allowed): Promise<List> => {
  const [items, onHand] = await Promise.all([repo.listShoppingListItems(db, row.id), onHandFor(db, userId, row)]);
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    dateCreated: row.dateCreated.toISOString(),
    isOwner: row.actions.includes('manage'),
    ownerName: row.ownerName,
    canEdit: row.actions.includes('edit'),
    itemListElement: items.map((i) => itemView(i, onHand)),
  };
};

export async function listLists(db: Db, userId: string): Promise<Summary[]> {
  return (await repo.listShoppingLists(db, userId)).map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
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

export async function ensurePantry(db: Db, userId: string): Promise<List> {
  return getList(db, userId, await repo.ensurePantry(db, userId));
}

/** Dated items of the pantries the user may view, up to their lead time from `today` (their own date). */
export async function expiringItems(db: Db, userId: string, today: string): Promise<z.infer<typeof Expiring>> {
  const days = (await repo.findPantryReminderDays(db, userId)) ?? PANTRY_SOON_DAYS;
  const until = new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
  const rows = await repo.listExpiringPantryItems(db, userId, { until });
  return { days, items: rows.map(({ ownerUserId, ...r }) => ({ ...r, isOwn: ownerUserId === userId })) };
}

export async function getList(db: Db, userId: string, id: string): Promise<List> {
  return listView(db, userId, await allowed(db, userId, id, 'view'));
}

/** A pantry has no name of its own and is emptied item by item, so its owner can't rename or delete it either. */
async function managedList(db: Db, userId: string, id: string): Promise<Allowed> {
  const row = await allowed(db, userId, id, 'manage');
  if (row.kind === 'pantry') throw new ValidationError("A pantry can't be renamed or deleted.");
  return row;
}

export async function renameList(db: Db, userId: string, id: string, name: string): Promise<List> {
  const row = await managedList(db, userId, id);
  await repo.renameShoppingList(db, id, name);
  return listView(db, userId, { ...row, name });
}

export async function deleteList(db: Db, userId: string, id: string): Promise<void> {
  await managedList(db, userId, id);
  await repo.deleteShoppingList(db, id);
}

type Patch = z.infer<typeof ShoppingItemPatch>;

const hasDetails = (input: Patch): boolean =>
  [input.expires, input.location, input.description, input.image].some((v) => v != null);

/** A pantry item is never ticked off; a list item is only a thing to buy and how much. */
function fits(kind: List['kind'], input: Patch): void {
  if (kind === 'pantry' && input.checked !== undefined) throw new ValidationError("A pantry item can't be ticked.");
  if (kind === 'list' && hasDetails(input)) throw new ValidationError('Only pantry items have these details.');
}

/**
 * The caller's own upload, on no recipe and no other item: a photo is readable by whoever may view the
 * pantry, so naming someone else's must never work.
 */
async function usable(db: Db, userId: string, image: string): Promise<void> {
  const asset = await repo.findAsset(db, image);
  if (asset?.ownerUserId !== userId || asset.recipeId || (await repo.isItemPhoto(db, image))) {
    throw new ValidationError("That photo can't be used here.");
  }
}

export async function addItem(
  db: Db,
  userId: string,
  listId: string,
  input: z.infer<typeof ShoppingItemInput>,
): Promise<Item> {
  const list = await allowed(db, userId, listId, 'edit');
  fits(list.kind, input);
  const onHand = await onHandFor(db, userId, list);
  if (list.kind === 'pantry' && !hasDetails(input)) {
    // Before the limit, so a full pantry still answers for what it already holds. One with a date is a
    // batch of its own, so a name alone never lands on it.
    // shortcut: two simultaneous adds of one name can both land; add a unique normalised column if it matters.
    const matches = onHandMatcher([input.name]);
    const have = (await repo.listShoppingListItems(db, listId)).find((r) => !r.expires && matches(r.name));
    if (have) {
      const amount = input.quantity && { quantity: input.quantity, unitText: input.unitText ?? null };
      const row = amount ? await repo.updateShoppingListItem(db, listId, have.id, amount) : have;
      if (!row) throw itemNotFound();
      return itemView(row, onHand);
    }
  }
  if ((await repo.countShoppingListItems(db, listId)) >= SHOPPING_LIMITS.items) {
    throw new ValidationError(`A list can hold up to ${SHOPPING_LIMITS.items} items.`);
  }
  if (input.image) await usable(db, userId, input.image);
  return itemView(await repo.insertShoppingListItem(db, listId, input), onHand);
}

export async function changeItem(db: Db, userId: string, listId: string, itemId: string, patch: Patch): Promise<Item> {
  const list = await allowed(db, userId, listId, 'edit');
  fits(list.kind, patch);
  if (patch.image) {
    const before = await repo.findShoppingListItem(db, listId, itemId);
    if (!before) throw itemNotFound();
    if (before.image !== patch.image) await usable(db, userId, patch.image);
  }
  const row = await repo.updateShoppingListItem(db, listId, itemId, patch);
  if (!row) throw itemNotFound();
  return itemView(row, await onHandFor(db, userId, list));
}

export async function removeItem(db: Db, userId: string, listId: string, itemId: string): Promise<void> {
  await allowed(db, userId, listId, 'edit');
  if (!(await repo.deleteShoppingListItem(db, listId, itemId))) throw itemNotFound();
}
