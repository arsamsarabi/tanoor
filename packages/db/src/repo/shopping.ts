// Shopping lists and their items. These queries do not decide who may see a list: the server applies
// shoppingListActions (@tanoor/core) before it reads or writes one.
import { and, asc, count, eq, getTableColumns, or, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { shoppingListItems, shoppingLists, users } from '../schema';
import { shoppingListGranted } from './grants';

export type ShoppingListRow = typeof shoppingLists.$inferSelect;
export type ShoppingListItemRow = typeof shoppingListItems.$inferSelect;
export type ShoppingListItemValues = Partial<
  Pick<
    ShoppingListItemRow,
    'name' | 'quantity' | 'unitText' | 'checked' | 'expires' | 'location' | 'description' | 'image'
  >
>;

export type OwnedShoppingListRow = ShoppingListRow & { ownerName: string };

export interface ShoppingListSummaryRow extends OwnedShoppingListRow {
  itemCount: number;
  uncheckedCount: number;
}

/** The lists shown to a user, A to Z: their own and those a household grant lets them read, each once. */
export function listShoppingLists(db: Executor, userId: string): Promise<ShoppingListSummaryRow[]> {
  return db
    .select({
      id: shoppingLists.id,
      ownerUserId: shoppingLists.ownerUserId,
      name: shoppingLists.name,
      kind: shoppingLists.kind,
      dateCreated: shoppingLists.dateCreated,
      ownerName: users.name,
      itemCount: count(shoppingListItems.id),
      uncheckedCount: sql<number>`(count(${shoppingListItems.id}) filter (where not ${shoppingListItems.checked}))::int`,
    })
    .from(shoppingLists)
    .innerJoin(users, eq(users.id, shoppingLists.ownerUserId))
    .leftJoin(shoppingListItems, eq(shoppingListItems.listId, shoppingLists.id))
    .where(or(eq(shoppingLists.ownerUserId, userId), shoppingListGranted(userId)))
    .groupBy(shoppingLists.id, users.name)
    .orderBy(asc(sql`lower(${shoppingLists.name})`), asc(shoppingLists.dateCreated), asc(shoppingLists.id));
}

export async function findShoppingList(db: Executor, id: string): Promise<OwnedShoppingListRow | undefined> {
  const [row] = await db
    .select({ ...getTableColumns(shoppingLists), ownerName: users.name })
    .from(shoppingLists)
    .innerJoin(users, eq(users.id, shoppingLists.ownerUserId))
    .where(eq(shoppingLists.id, id));
  return row;
}

/** Lists only: the pantry is not one of the user's limited lists. */
export async function countShoppingLists(db: Executor, ownerUserId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(shoppingLists)
    .where(and(eq(shoppingLists.ownerUserId, ownerUserId), eq(shoppingLists.kind, 'list')));
  return row?.n ?? 0;
}

/** The user's pantry, made empty and unshared if they have none. Safe to repeat and to race. */
export async function ensurePantry(db: Executor, ownerUserId: string): Promise<string> {
  await db
    .insert(shoppingLists)
    .values({ id: crypto.randomUUID(), ownerUserId, name: 'Pantry', kind: 'pantry' })
    .onConflictDoNothing({ target: shoppingLists.ownerUserId, where: sql`kind = 'pantry'` });
  const [row] = await db
    .select({ id: shoppingLists.id })
    .from(shoppingLists)
    .where(and(eq(shoppingLists.ownerUserId, ownerUserId), eq(shoppingLists.kind, 'pantry')));
  if (!row) throw new Error('insert returned no pantry');
  return row.id;
}

/** Pantries the viewer may view: their own and those shared with them. */
const viewablePantry = (viewerId: string): ReturnType<typeof and> =>
  and(eq(shoppingLists.kind, 'pantry'), or(eq(shoppingLists.ownerUserId, viewerId), shoppingListGranted(viewerId)));

/** What is in every pantry the viewer may view. */
export function listPantryThings(db: Executor, viewerId: string): Promise<{ name: string; expires: string | null }[]> {
  return db
    .select({ name: shoppingListItems.name, expires: shoppingListItems.expires })
    .from(shoppingListItems)
    .innerJoin(shoppingLists, eq(shoppingLists.id, shoppingListItems.listId))
    .where(viewablePantry(viewerId));
}

/** Whether the photo is on an item of a pantry the viewer may view. */
export async function isPantryPhotoFor(db: Executor, assetId: string, viewerId: string): Promise<boolean> {
  const rows = await db
    .select({ id: shoppingListItems.id })
    .from(shoppingListItems)
    .innerJoin(shoppingLists, eq(shoppingLists.id, shoppingListItems.listId))
    .where(and(eq(shoppingListItems.image, assetId), viewablePantry(viewerId)))
    .limit(1);
  return rows.length > 0;
}

/** Whether any item already has this photo: a photo belongs to one. */
export async function isItemPhoto(db: Executor, assetId: string): Promise<boolean> {
  const rows = await db
    .select({ id: shoppingListItems.id })
    .from(shoppingListItems)
    .where(eq(shoppingListItems.image, assetId))
    .limit(1);
  return rows.length > 0;
}

export async function insertShoppingList(
  db: Executor,
  ownerUserId: string,
  name: string,
  dateCreated?: Date,
): Promise<ShoppingListRow> {
  const [row] = await db
    .insert(shoppingLists)
    .values({ id: crypto.randomUUID(), ownerUserId, name, dateCreated })
    .returning();
  if (!row) throw new Error('insert returned no shopping list');
  return row;
}

export async function renameShoppingList(db: Executor, id: string, name: string): Promise<void> {
  await db.update(shoppingLists).set({ name }).where(eq(shoppingLists.id, id));
}

export async function deleteShoppingList(db: Executor, id: string): Promise<void> {
  await db.delete(shoppingLists).where(eq(shoppingLists.id, id));
}

/** In the order they were added, so ticking one off never moves it. */
export function listShoppingListItems(db: Executor, listId: string): Promise<ShoppingListItemRow[]> {
  return db
    .select()
    .from(shoppingListItems)
    .where(eq(shoppingListItems.listId, listId))
    .orderBy(asc(shoppingListItems.dateCreated), asc(shoppingListItems.id));
}

export async function countShoppingListItems(db: Executor, listId: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(shoppingListItems).where(eq(shoppingListItems.listId, listId));
  return row?.n ?? 0;
}

export async function insertShoppingListItem(
  db: Executor,
  listId: string,
  values: ShoppingListItemValues & { name: string; dateCreated?: Date },
): Promise<ShoppingListItemRow> {
  const [row] = await db
    .insert(shoppingListItems)
    .values({ ...values, id: crypto.randomUUID(), listId })
    .returning();
  if (!row) throw new Error('insert returned no shopping list item');
  return row;
}

/** In the order given: each is a millisecond after the last, as items are read back oldest first. */
export async function insertShoppingListItems(
  db: Executor,
  listId: string,
  values: readonly (ShoppingListItemValues & { name: string })[],
): Promise<void> {
  if (!values.length) return;
  const now = Date.now();
  await db
    .insert(shoppingListItems)
    .values(values.map((v, i) => ({ ...v, id: crypto.randomUUID(), listId, dateCreated: new Date(now + i) })));
}

// The item is matched with its list, so an id from another list never gets past that list's access check.
const itemOf = (listId: string, itemId: string): ReturnType<typeof and> =>
  and(eq(shoppingListItems.id, itemId), eq(shoppingListItems.listId, listId));

export async function findShoppingListItem(
  db: Executor,
  listId: string,
  itemId: string,
): Promise<ShoppingListItemRow | undefined> {
  const [row] = await db.select().from(shoppingListItems).where(itemOf(listId, itemId));
  return row;
}

export async function updateShoppingListItem(
  db: Executor,
  listId: string,
  itemId: string,
  values: ShoppingListItemValues,
): Promise<ShoppingListItemRow | undefined> {
  const [row] = await db.update(shoppingListItems).set(values).where(itemOf(listId, itemId)).returning();
  return row;
}

export async function deleteShoppingListItem(db: Executor, listId: string, itemId: string): Promise<boolean> {
  const done = await db.delete(shoppingListItems).where(itemOf(listId, itemId)).returning({ id: shoppingListItems.id });
  return done.length > 0;
}

/** For the user's export: the lists they own, with their items. */
export async function listShoppingListsForExport(
  db: Executor,
  ownerUserId: string,
): Promise<(ShoppingListRow & { items: ShoppingListItemRow[] })[]> {
  const rows = await db
    .select({ list: shoppingLists, item: shoppingListItems })
    .from(shoppingLists)
    .leftJoin(shoppingListItems, eq(shoppingListItems.listId, shoppingLists.id))
    .where(eq(shoppingLists.ownerUserId, ownerUserId))
    .orderBy(
      asc(shoppingLists.dateCreated),
      asc(shoppingLists.id),
      asc(shoppingListItems.dateCreated),
      asc(shoppingListItems.id),
    );
  const lists = new Map<string, ShoppingListRow & { items: ShoppingListItemRow[] }>();
  for (const { list, item } of rows) {
    const entry = lists.get(list.id) ?? { ...list, items: [] };
    if (item) entry.items.push(item);
    lists.set(list.id, entry);
  }
  return [...lists.values()];
}
