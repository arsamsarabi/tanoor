// The recipes around one recipe in its adaptation family tree: the ones it is based on and the ones based on
// it, many generations each way (schema.org isBasedOn, followed through `parent_recipe_id`). Which of them a
// viewer may be shown is decided here, in the same query, and everything else comes back without details.
import { MAX_ANCESTOR_DEPTH, MAX_DESCENDANT_DEPTH, type WalkRow } from '@tanoor/core/recipes';
import { and, eq, isNull, or, type SQL, sql } from 'drizzle-orm';
import type { Executor } from '../client';
import { recipes, users } from '../schema';
import { grantedTo } from './grants';
import { followsOwner } from './social';

/** The most steps either walk reads, readable or not: a very wide family is cut off rather than loaded whole. */
const MAX_WALK_ROWS = 5000;

/**
 * Who may be named in someone's tree. Narrower than readableBy on purpose: a tree lists and links many
 * recipes, so an Unlisted one (readable only by its secret link) never appears in it for anyone but its owner
 * or someone a household grant reaches, the same rule as naming an original (canLinkOriginal).
 */
const shownTo = (viewerId: string | null): SQL =>
  viewerId === null
    ? (and(isNull(recipes.hiddenAt), eq(recipes.visibility, 'public')) as SQL)
    : (or(
        eq(recipes.ownerUserId, viewerId),
        and(
          isNull(recipes.hiddenAt),
          or(
            eq(recipes.visibility, 'public'),
            grantedTo(viewerId),
            and(eq(recipes.visibility, 'followers'), followsOwner(viewerId)),
          ),
        ),
      ) as SQL);

interface Raw extends Record<string, unknown> {
  id: string;
  parent_id: string | null;
  depth: number;
  readable: boolean;
  name: string | null;
  author_name: string | null;
  author_handle: string | null;
  date_created: Date | string | null;
}

/** Takes the walk's steps and, for each, whether the viewer may be shown it (and only then what it is). */
async function present(db: Executor, walk: SQL, viewerId: string | null): Promise<WalkRow[]> {
  const res = await db.execute<Raw>(sql`
    with recursive ${walk}
    select x.id, x.parent_id, x.depth, x.readable,
      case when x.readable then x.name end as name,
      case when x.readable then x.author_name end as author_name,
      case when x.readable then x.author_handle end as author_handle,
      case when x.readable then x.date_created end as date_created
    from (
      select c.id, c.parent_id, c.depth, (${shownTo(viewerId)}) as readable,
        ${recipes.name} as name, ${users.name} as author_name,
        case when ${users.profilePublic} and not ${users.banned} then ${users.handle} end as author_handle,
        ${recipes.dateCreated} as date_created
      from capped c
      join ${recipes} on ${recipes.id} = c.id
      join ${users} on ${users.id} = ${recipes.ownerUserId}
    ) x`);
  return res.rows.map(
    (r: Raw): WalkRow => ({
      id: r.id,
      parentId: r.parent_id,
      depth: Number(r.depth),
      details: r.readable
        ? {
            name: r.name ?? '',
            author: { name: r.author_name ?? '', handle: r.author_handle },
            dateCreated: new Date(r.date_created ?? 0),
          }
        : null,
    }),
  );
}

/**
 * Every recipe below `rootId`, one generation past MAX_DESCENDANT_DEPTH so overflow shows. A recipe that is
 * its own ancestor (impossible through the API, which only sets the parent on insert) is not walked twice.
 * The walk is breadth first, so the row limit cuts the deepest generation first.
 */
export async function findAdaptations(db: Executor, rootId: string, viewerId: string | null): Promise<WalkRow[]> {
  return present(
    db,
    sql`walk(id, parent_id, depth, path) as (
      select r.id, r.parent_recipe_id, 1, array[${rootId}::uuid, r.id] from ${recipes} r where r.parent_recipe_id = ${rootId}
      union all
      select r.id, r.parent_recipe_id, w.depth + 1, w.path || r.id
      from ${recipes} r join walk w on r.parent_recipe_id = w.id
      where w.depth <= ${MAX_DESCENDANT_DEPTH} and r.id <> all(w.path)
    ), capped as (select * from walk limit ${MAX_WALK_ROWS})`,
    viewerId,
  );
}

/** The recipes `rootId` is based on, nearest first, up to MAX_ANCESTOR_DEPTH plus one to show overflow. */
export async function findOriginals(db: Executor, rootId: string, viewerId: string | null): Promise<WalkRow[]> {
  return present(
    db,
    sql`walk(id, parent_id, depth, path) as (
      select p.id, p.parent_recipe_id, 1, array[${rootId}::uuid, p.id]
      from ${recipes} r join ${recipes} p on p.id = r.parent_recipe_id where r.id = ${rootId}
      union all
      select p.id, p.parent_recipe_id, w.depth + 1, w.path || p.id
      from walk w join ${recipes} p on p.id = w.parent_id
      where w.depth <= ${MAX_ANCESTOR_DEPTH} and p.id <> all(w.path)
    ), capped as (select * from walk limit ${MAX_WALK_ROWS})`,
    viewerId,
  );
}
