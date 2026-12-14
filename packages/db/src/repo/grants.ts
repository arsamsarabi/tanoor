// What a household's grants let a viewer reach: the SQL side of core's `permissionFor`, plus the grant rows.
// Every read of someone else's Private recipe or collection goes through `grantedTo` or `collectionGranted`,
// and of their shopping list through `shoppingListGranted` or `shoppingListGrantsFor`.
import {
  DEFAULT_PERMISSIONS,
  HOUSEHOLD_ROLES,
  type PermissionOverrides,
  type ResourceType,
} from '@tanoor/core/households';
import { and, asc, eq, type SQL, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { collections, recipes, resourceGrants, shoppingLists } from '../schema';

/** Where each shareable type lives: its table, and its column on a grant. */
interface Target {
  table: typeof recipes | typeof collections | typeof shoppingLists;
  column: typeof resourceGrants.recipeId | typeof resourceGrants.collectionId | typeof resourceGrants.shoppingListId;
  value: (id: string) => { recipeId: string } | { collectionId: string } | { shoppingListId: string };
}
const TARGETS: Record<ResourceType, Target> = {
  recipe: {
    table: recipes,
    column: resourceGrants.recipeId,
    value: (id: string): { recipeId: string } => ({ recipeId: id }),
  },
  collection: {
    table: collections,
    column: resourceGrants.collectionId,
    value: (id: string): { collectionId: string } => ({ collectionId: id }),
  },
  shoppingList: {
    table: shoppingLists,
    column: resourceGrants.shoppingListId,
    value: (id: string): { shoppingListId: string } => ({ shoppingListId: id }),
  },
};

/** Grant row `g` lets `role` (by default the viewer's membership `m`) do something with a `type`. */
const allows = (type: ResourceType, role: SQL = sql`m.role`): SQL => {
  const byRole = sql.join(
    HOUSEHOLD_ROLES.map((r) => sql`when ${r} then ${DEFAULT_PERMISSIONS[type][r]}`),
    sql` `,
  );
  return sql`coalesce(g.permissions ->> ${role}, case ${role} ${byRole} end) <> 'none'`;
};

/**
 * Whether a grant lets the viewer read the recipe in the outer query (the `recipes` table): shared itself, or
 * in a shared collection of its owner's. A grant conveys only what its owner owns, while they are a member.
 * Within one household the recipe's own grant decides: its `none` isn't undone by a shared collection.
 */
export const grantedTo = (viewerId: string): SQL => sql`exists (
  select 1 from resource_grants g
  join household_members m on m.household_id = g.household_id and m.user_id = ${viewerId}
  join household_members o on o.household_id = g.household_id and o.user_id = recipes.owner_user_id
  where (g.recipe_id = recipes.id and ${allows('recipe')})
    or (${allows('collection')} and not exists (
      select 1 from resource_grants own where own.household_id = g.household_id and own.recipe_id = recipes.id
    ) and exists (
      select 1 from collection_recipes cr join collections c on c.id = cr.collection_id
      where c.id = g.collection_id and cr.recipe_id = recipes.id and c.owner_user_id = recipes.owner_user_id)))`;

/** Whether a grant lets the viewer read the collection in the outer query (the `collections` table). */
export const collectionGranted = (viewerId: string): SQL => sql`exists (
  select 1 from resource_grants g
  join household_members m on m.household_id = g.household_id and m.user_id = ${viewerId}
  join household_members o on o.household_id = g.household_id and o.user_id = collections.owner_user_id
  where g.collection_id = collections.id and ${allows('collection')})`;

/** Whether a grant lets the viewer read the list in the outer query (the `shopping_lists` table). */
export const shoppingListGranted = (viewerId: string): SQL => sql`exists (
  select 1 from resource_grants g
  join household_members m on m.household_id = g.household_id and m.user_id = ${viewerId}
  join household_members o on o.household_id = g.household_id and o.user_id = shopping_lists.owner_user_id
  where g.shopping_list_id = shopping_lists.id and ${allows('shoppingList')})`;

/** The viewer's role and each grant's overrides, for every grant of the list that could reach them. */
export async function shoppingListGrantsFor(
  db: Executor,
  listId: string,
  viewerId: string,
): Promise<{ role: (typeof HOUSEHOLD_ROLES)[number]; permissions: PermissionOverrides }[]> {
  const res = await db.execute<{ role: (typeof HOUSEHOLD_ROLES)[number]; permissions: PermissionOverrides }>(sql`
    select m.role, g.permissions from resource_grants g
    join shopping_lists l on l.id = g.shopping_list_id
    join household_members m on m.household_id = g.household_id and m.user_id = ${viewerId}
    join household_members o on o.household_id = g.household_id and o.user_id = l.owner_user_id
    where l.id = ${listId}`);
  return res.rows;
}

/** `grantedTo` for one recipe: what core's canRead takes. */
export async function isRecipeGranted(db: Executor, recipeId: string, viewerId: string): Promise<boolean> {
  const rows = await db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(eq(recipes.id, recipeId), grantedTo(viewerId)));
  return rows.length > 0;
}

/** The viewer's role and each grant's overrides, for every grant of the collection that could reach them. */
export async function collectionGrantsFor(
  db: Executor,
  collectionId: string,
  viewerId: string,
): Promise<{ role: (typeof HOUSEHOLD_ROLES)[number]; permissions: PermissionOverrides }[]> {
  const res = await db.execute<{ role: (typeof HOUSEHOLD_ROLES)[number]; permissions: PermissionOverrides }>(sql`
    select m.role, g.permissions from resource_grants g
    join collections c on c.id = g.collection_id
    join household_members m on m.household_id = g.household_id and m.user_id = ${viewerId}
    join household_members o on o.household_id = g.household_id and o.user_id = c.owner_user_id
    where c.id = ${collectionId}`);
  return res.rows;
}

export async function findResourceOwner(db: Executor, type: ResourceType, id: string): Promise<string | undefined> {
  const { table } = TARGETS[type];
  const [row] = await db.select({ ownerUserId: table.ownerUserId }).from(table).where(eq(table.id, id));
  return row?.ownerUserId ?? undefined;
}

/** Shares the resource with the household, or replaces the overrides of the existing grant. */
export async function upsertGrant(
  db: Executor,
  householdId: string,
  type: ResourceType,
  resourceId: string,
  permissions: PermissionOverrides,
): Promise<void> {
  await db
    .insert(resourceGrants)
    .values({
      id: crypto.randomUUID(),
      householdId,
      ...TARGETS[type].value(resourceId),
      permissions,
    })
    .onConflictDoUpdate({ target: [TARGETS[type].column, resourceGrants.householdId], set: { permissions } });
}

export async function deleteGrant(
  db: Executor,
  householdId: string,
  type: ResourceType,
  resourceId: string,
): Promise<boolean> {
  const gone = await db
    .delete(resourceGrants)
    .where(and(eq(resourceGrants.householdId, householdId), eq(TARGETS[type].column, resourceId)))
    .returning({ id: resourceGrants.id });
  return gone.length > 0;
}

/** Which households the resource is shared with. */
export async function listGrantsOf(
  db: Executor,
  type: ResourceType,
  resourceId: string,
): Promise<{ householdId: string; permissions: PermissionOverrides }[]> {
  return db
    .select({ householdId: resourceGrants.householdId, permissions: resourceGrants.permissions })
    .from(resourceGrants)
    .where(eq(TARGETS[type].column, resourceId))
    .orderBy(asc(resourceGrants.dateCreated));
}

/** Drops what this user shared with the household, as they stop being a member. */
export async function deleteGrantsByOwner(db: Executor, householdId: string, ownerId: string): Promise<void> {
  await db.execute(sql`
    delete from resource_grants g where g.household_id = ${householdId} and (
      exists (select 1 from recipes r where r.id = g.recipe_id and r.owner_user_id = ${ownerId})
      or exists (select 1 from collections c where c.id = g.collection_id and c.owner_user_id = ${ownerId})
      or exists (select 1 from shopping_lists l where l.id = g.shopping_list_id and l.owner_user_id = ${ownerId}))`);
}

export interface SharedRow {
  resourceType: ResourceType;
  resourceId: string;
  name: string;
  ownerUserId: string;
  ownerName: string;
  permissions: PermissionOverrides;
  dateShared: string;
  /** A shopping list that is a pantry, for the wording. */
  isPantry: boolean;
}

/**
 * What is shared with one household that this member may see, newest first: their own things, and others'
 * that aren't hidden and that their role gets something from.
 */
export async function listSharedWith(
  db: Executor,
  householdId: string,
  viewer: { userId: string; role: (typeof HOUSEHOLD_ROLES)[number] },
  page: { offset: number; limit: number },
): Promise<SharedRow[]> {
  const role = sql`${viewer.role}::text`;
  const res = await db.execute<SharedRow & Record<string, unknown>>(sql`
    select 'recipe' as "resourceType", r.id as "resourceId", r.name, r.owner_user_id as "ownerUserId",
      u.name as "ownerName", g.permissions, g.date_created as "dateShared",
      false as "isPantry"
    from resource_grants g join recipes r on r.id = g.recipe_id join users u on u.id = r.owner_user_id
    where g.household_id = ${householdId}
      and (r.owner_user_id = ${viewer.userId} or (r.hidden_at is null and ${allows('recipe', role)}))
    union all
    select 'collection', c.id, c.name, c.owner_user_id, u.name, g.permissions, g.date_created, false
    from resource_grants g join collections c on c.id = g.collection_id join users u on u.id = c.owner_user_id
    where g.household_id = ${householdId}
      and (c.owner_user_id = ${viewer.userId} or ${allows('collection', role)})
    union all
    select 'shoppingList', l.id, l.name, l.owner_user_id, u.name, g.permissions, g.date_created, l.kind = 'pantry'
    from resource_grants g join shopping_lists l on l.id = g.shopping_list_id join users u on u.id = l.owner_user_id
    where g.household_id = ${householdId}
      and (l.owner_user_id = ${viewer.userId} or ${allows('shoppingList', role)})
    order by "dateShared" desc, "resourceId"
    limit ${page.limit} offset ${page.offset}`);
  return res.rows;
}

/**
 * Each grant that reaches the viewer on another cook's collection, and whether that collection holds the
 * recipe. The recipe owner's own collections are left out: only they may add it there.
 */
export async function collectionGrantsReaching(
  db: Executor,
  viewerId: string,
  recipeId: string,
  recipeOwnerId: string,
): Promise<
  {
    id: string;
    name: string;
    ownerName: string;
    holds: boolean;
    role: (typeof HOUSEHOLD_ROLES)[number];
    permissions: PermissionOverrides;
  }[]
> {
  const res = await db.execute<{
    id: string;
    name: string;
    ownerName: string;
    holds: boolean;
    role: (typeof HOUSEHOLD_ROLES)[number];
    permissions: PermissionOverrides;
  }>(sql`
    select c.id, c.name, u.name as "ownerName", m.role, g.permissions,
      exists (select 1 from collection_recipes cr where cr.collection_id = c.id and cr.recipe_id = ${recipeId}) as holds
    from resource_grants g
    join collections c on c.id = g.collection_id
    join users u on u.id = c.owner_user_id
    join household_members m on m.household_id = g.household_id and m.user_id = ${viewerId}
    join household_members o on o.household_id = g.household_id and o.user_id = c.owner_user_id
    where c.owner_user_id <> ${viewerId} and c.owner_user_id <> ${recipeOwnerId}
    order by lower(c.name), c.id`);
  return res.rows;
}
