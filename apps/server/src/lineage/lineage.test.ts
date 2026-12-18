import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { MAX_ANCESTOR_DEPTH, MAX_DESCENDANT_DEPTH, MAX_FAMILY_NODES } from '@tanoor/core/recipes';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi } from '@/testing';

interface Node {
  id: string;
  name: string;
  author: { name: string; handle: string | null };
  parentId: string | null;
  relation: 'ancestor' | 'self' | 'adaptation';
}
interface Tree {
  nodes: Node[];
  truncated: boolean;
}
type Vis = 'private' | 'followers' | 'unlisted' | 'public';

describe.skipIf(!testDatabaseUrl)('a recipe family tree', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let ann = ''; // owns the whole chain
  let bob = ''; // follows Ann
  let cy = ''; // a stranger
  let dan = ''; // followed Ann, then Ann blocked him
  let eve = ''; // blocked Ann, after following her
  let hal = ''; // in Ann's household, which shares every node of the chain
  let annId = '';
  let home = '';

  const sql = (text: string, values: unknown[] = []): Promise<{ rows: Record<string, unknown>[] }> =>
    t.pool.query(text, values);
  /** A recipe row made directly, so a family of hundreds is quick to build. */
  const node = async (
    name: string,
    parent: string | null,
    visibility: Vis = 'public',
    owner = annId,
  ): Promise<string> => {
    const res = await sql(
      `insert into recipes (id, owner_user_id, name, recipe_ingredient, recipe_instructions, suitable_for_diet, allergens,
         additional_property, visibility, parent_recipe_id, date_created)
       values (gen_random_uuid(), $1, $2, '[]', '[]', '{}', '{}', '[]', $3, $4, clock_timestamp()) returning id`,
      [owner, name, visibility, parent],
    );
    return (res.rows[0] as { id: string }).id;
  };
  const tree = async (id: string, cookie: string): Promise<Response> =>
    api.call('GET', `/lineage/recipes/${id}`, cookie);
  const read = async (id: string, cookie: string): Promise<Tree> => {
    const res = await tree(id, cookie);
    expect(res.status).toBe(200);
    return (await res.json()) as Tree;
  };
  const userId = async (cookie: string): Promise<string> =>
    ((await (await api.call('GET', '/auth/get-session', cookie)).json()) as { user: { id: string } }).user.id;
  const names = (tr: Tree): string[] => tr.nodes.map((n) => n.name);
  const parents = (tr: Tree): Record<string, string | null> =>
    Object.fromEntries(tr.nodes.map((n) => [n.name, tr.nodes.find((p) => p.id === n.parentId)?.name ?? null]));

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    cy = await api.signUp('Cy');
    dan = await api.signUp('Dan');
    eve = await api.signUp('Eve');
    hal = await api.signUp('Hal');
    annId = await userId(ann);
    await repo.updateInstanceSettings(t.db, { social: true });
    expect((await api.call('PATCH', '/me/profile', ann, { handle: 'ann', profilePublic: true })).status).toBe(200);
    for (const who of [bob, dan])
      expect((await api.call('POST', '/social/follows', who, { handle: 'ann' })).status).toBe(204);
    expect((await api.call('POST', '/social/follows', eve, { handle: 'ann' })).status).toBe(204);
    expect((await api.call('POST', '/social/blocks', ann, { userId: await userId(dan) })).status).toBe(204);
    expect((await api.call('POST', '/social/blocks', eve, { userId: annId })).status).toBe(204);
    home = ((await (await api.call('POST', '/households', ann, { name: 'Home' })).json()) as { id: string }).id;
    const { code } = (await (
      await api.call('POST', `/households/${home}/invites`, ann, { roleName: 'member' })
    ).json()) as {
      code: string;
    };
    expect((await api.call('POST', '/household-invites/accept', hal, { code })).status).toBe(200);
  });
  afterAll(() => t.drop());

  /** G > P > R > C > X, every recipe Ann's, each with a name no other test uses. */
  const chain = async (): Promise<Record<'g' | 'p' | 'r' | 'c' | 'x', string>> => {
    const g = await node('Gran', null);
    const p = await node('Par', g);
    const r = await node('Root', p);
    const c = await node('Child', r);
    const x = await node('Grandchild', c);
    return { g, p, r, c, x };
  };
  const set = (id: string, v: Vis): Promise<unknown> =>
    sql('update recipes set visibility = $2 where id = $1', [id, v]);
  const share = async (id: string): Promise<void> => {
    expect((await api.call('PUT', `/households/${home}/grants/recipe/${id}`, ann, {})).status).toBe(204);
  };

  // Who sees a node of each visibility (a non-root node: Unlisted is never listed). Hal's grant shows him all.
  const SEES: Record<
    Vis,
    Record<'owner' | 'follower' | 'stranger' | 'visitor' | 'blockedByOwner' | 'blockedOwner' | 'household', boolean>
  > = {
    private: {
      owner: true,
      follower: false,
      stranger: false,
      visitor: false,
      blockedByOwner: false,
      blockedOwner: false,
      household: true,
    },
    followers: {
      owner: true,
      follower: true,
      stranger: false,
      visitor: false,
      blockedByOwner: false,
      blockedOwner: false,
      household: true,
    },
    unlisted: {
      owner: true,
      follower: false,
      stranger: false,
      visitor: false,
      blockedByOwner: false,
      blockedOwner: false,
      household: true,
    },
    public: {
      owner: true,
      follower: true,
      stranger: true,
      visitor: true,
      blockedByOwner: true,
      blockedOwner: true,
      household: true,
    },
  };
  const viewers = () => ({
    owner: ann,
    follower: bob,
    stranger: cy,
    visitor: '',
    blockedByOwner: dan,
    blockedOwner: eve,
    household: hal,
  });

  test('a whole family shows to anyone who may read it all, with relations and parents', async () => {
    const f = await chain();
    const tr = await read(f.r, cy);
    expect(names(tr)).toEqual(['Gran', 'Par', 'Root', 'Child', 'Grandchild']);
    expect(tr.nodes.map((n) => n.relation)).toEqual(['ancestor', 'ancestor', 'self', 'adaptation', 'adaptation']);
    expect(parents(tr)).toEqual({ Gran: null, Par: 'Gran', Root: 'Par', Child: 'Root', Grandchild: 'Child' });
    expect(tr.truncated).toBe(false);
    expect(tr.nodes[0]?.author).toEqual({ name: 'Ann', handle: 'ann' });
    // Opening it from the middle of the family gives the same tree.
    expect(names(await read(f.x, '')).length).toBe(5);
  });

  for (const position of ['p', 'c', 'x'] as const) {
    for (const vis of ['private', 'followers', 'unlisted', 'public'] as Vis[]) {
      test(`${position === 'p' ? 'a parent' : position === 'c' ? 'a child' : 'a grandchild'} that is ${vis}: seen only by who may see it, never leaked`, async () => {
        const f = await chain();
        for (const id of Object.values(f)) await share(id);
        await set(f[position], vis);
        const hiddenName = { p: 'Par', c: 'Child', x: 'Grandchild' }[position];
        for (const [who, cookie] of Object.entries(viewers())) {
          const sees = SEES[vis][who as keyof (typeof SEES)[Vis]];
          const res = await tree(f.r, cookie);
          expect(res.status).toBe(200);
          const text = await res.text();
          const tr = JSON.parse(text) as Tree;
          expect(names(tr).includes(hiddenName)).toBe(sees);
          // Everything else is public, so the rest of the tree is always there.
          const expected = ['Gran', 'Par', 'Root', 'Child', 'Grandchild'].filter((n) => n !== hiddenName || sees);
          expect(names(tr)).toEqual(expected);
          expect(tr.truncated).toBe(false);
          if (!sees) {
            expect(text).not.toContain(hiddenName);
            expect(text).not.toContain(f[position]);
          }
          // A recipe whose parent is not shown hangs off the nearest one that is, as any other adaptation.
          if (!sees && position === 'p') expect(parents(tr).Root).toBe('Gran');
          if (!sees && position === 'c') expect(parents(tr).Grandchild).toBe('Root');
        }
      });
    }
  }

  // The root is read by canRead, so Unlisted is open to anyone with the link; Private and Followers are not.
  const ROOT: Record<Vis, Record<keyof ReturnType<typeof viewers>, boolean>> = {
    private: {
      owner: true,
      follower: false,
      stranger: false,
      visitor: false,
      blockedByOwner: false,
      blockedOwner: false,
      household: true,
    },
    followers: {
      owner: true,
      follower: true,
      stranger: false,
      visitor: false,
      blockedByOwner: false,
      blockedOwner: false,
      household: true,
    },
    unlisted: {
      owner: true,
      follower: true,
      stranger: true,
      visitor: true,
      blockedByOwner: true,
      blockedOwner: true,
      household: true,
    },
    public: {
      owner: true,
      follower: true,
      stranger: true,
      visitor: true,
      blockedByOwner: true,
      blockedOwner: true,
      household: true,
    },
  };
  for (const vis of ['private', 'followers', 'unlisted', 'public'] as Vis[]) {
    test(`the recipe itself being ${vis}: a 404, never a 403, for whoever may not read it`, async () => {
      const f = await chain();
      for (const id of Object.values(f)) await share(id);
      await set(f.r, vis);
      for (const [who, cookie] of Object.entries(viewers())) {
        const res = await tree(f.r, cookie);
        const may = ROOT[vis][who as keyof ReturnType<typeof viewers>];
        expect(res.status).toBe(may ? 200 : 404);
        if (!may) expect(await res.json()).toEqual({ error: 'Recipe not found' });
        else expect((await res.json()) as Tree).toMatchObject({ truncated: false });
      }
    });
  }

  test('an Unlisted recipe in the tree stays unlisted: its link is not handed to everyone who reads the root', async () => {
    const f = await chain();
    await set(f.c, 'unlisted');
    expect(names(await read(f.r, cy))).not.toContain('Child');
    expect(names(await read(f.r, ann))).toContain('Child');
  });

  test('a recipe hidden by an admin is for its owner alone, at every position, even with a grant or a follow', async () => {
    const f = await chain();
    for (const id of Object.values(f)) await share(id);
    await sql('update recipes set hidden_at = now() where id = any($1)', [[f.p, f.c]]);
    for (const cookie of [bob, cy, '', hal]) {
      const tr = await read(f.r, cookie);
      expect(names(tr)).toEqual(['Gran', 'Root', 'Grandchild']);
      expect(parents(tr)).toEqual({ Gran: null, Root: 'Gran', Grandchild: 'Root' });
    }
    expect(names(await read(f.r, ann))).toEqual(['Gran', 'Par', 'Root', 'Child', 'Grandchild']);
    await sql('update recipes set hidden_at = now() where id = $1', [f.r]);
    expect((await tree(f.r, cy)).status).toBe(404);
    expect((await tree(f.r, hal)).status).toBe(404);
  });

  test('an unreadable middle hides the whole subtree only reachable through it, nothing else', async () => {
    const root = await node('Top', null);
    const mid = await node('Mid', root, 'private');
    const deep = await node('Deep', mid, 'private');
    await node('Deeper', deep, 'public');
    const tr = await read(root, cy);
    expect(names(tr)).toEqual(['Top', 'Deeper']);
    expect(parents(tr)).toEqual({ Top: null, Deeper: 'Top' });
    expect(JSON.stringify(tr)).not.toMatch(/Mid|Deep\b/);
  });

  test('with social off a Followers recipe is unreadable even to its followers', async () => {
    const f = await chain();
    await set(f.c, 'followers');
    expect(names(await read(f.r, bob))).toContain('Child');
    await repo.updateInstanceSettings(t.db, { social: false });
    try {
      expect(names(await read(f.r, bob))).not.toContain('Child');
    } finally {
      await repo.updateInstanceSettings(t.db, { social: true });
    }
  });

  test('another cook adapting a public recipe shows under their own name', async () => {
    const bobId = await userId(bob);
    const root = await node('Base', null);
    await node('Bobs take', root, 'public', bobId);
    const tr = await read(root, '');
    expect(tr.nodes.find((n) => n.name === 'Bobs take')?.author).toEqual({ name: 'Bob', handle: null });
  });

  test('a recipe nobody can read, or that does not exist, is a 404', async () => {
    expect((await tree('00000000-0000-4000-8000-000000000000', ann)).status).toBe(404);
    expect((await tree('not-a-uuid', ann)).status).toBe(400);
  });

  test(`${MAX_DESCENDANT_DEPTH} generations show; one more is cut and reported`, async () => {
    let id = await node('Gen0', null);
    const root = id;
    for (let i = 1; i <= MAX_DESCENDANT_DEPTH; i++) id = await node(`Gen${i}`, id);
    const full = await read(root, cy);
    expect(full.nodes.length).toBe(MAX_DESCENDANT_DEPTH + 1);
    expect(full.truncated).toBe(false);
    await node(`Gen${MAX_DESCENDANT_DEPTH + 1}`, id);
    const cut = await read(root, cy);
    expect(cut.nodes.length).toBe(MAX_DESCENDANT_DEPTH + 1);
    expect(cut.truncated).toBe(true);
  });

  test(`${MAX_ANCESTOR_DEPTH} ancestors show; one more is cut and reported`, async () => {
    let id = await node('Anc0', null);
    for (let i = 1; i <= MAX_ANCESTOR_DEPTH + 1; i++) id = await node(`Anc${i}`, id);
    const root = await node('Leaf', id);
    const tr = await read(root, cy);
    expect(tr.truncated).toBe(true);
    expect(tr.nodes.length).toBe(MAX_ANCESTOR_DEPTH + 1);
    expect(tr.nodes[0]?.parentId).toBeNull();
    expect(tr.nodes.at(-1)?.relation).toBe('self');
  });

  test(`at most ${MAX_FAMILY_NODES} recipes come back, the nearest generations first`, async () => {
    const root = await node('Wide', null);
    const first = await node('First', root);
    for (let i = 0; i < MAX_FAMILY_NODES + 5; i++) await node(`Kid ${i}`, root);
    await node('Grand', first);
    const tr = await read(root, cy);
    expect(tr.nodes.length).toBe(MAX_FAMILY_NODES);
    expect(tr.truncated).toBe(true);
    // Every node's parent is in the response.
    for (const n of tr.nodes) if (n.parentId) expect(tr.nodes.some((p) => p.id === n.parentId)).toBe(true);
  });

  test('recipes the viewer may not see change neither the count nor the truncated flag', async () => {
    const root = await node('Quiet', null);
    for (let i = 0; i < MAX_FAMILY_NODES + 5; i++) await node(`Secret ${i}`, root, 'private');
    const tr = await read(root, cy);
    expect(names(tr)).toEqual(['Quiet']);
    expect(tr.truncated).toBe(false);
    expect(names(await read(root, ann)).length).toBe(MAX_FAMILY_NODES);
  });

  test('a loop in the parents cannot hang or repeat a recipe', async () => {
    const a = await node('Loop A', null);
    const b = await node('Loop B', a);
    const c = await node('Loop C', b);
    await sql('update recipes set parent_recipe_id = $1 where id = $2', [c, a]);
    const tr = await read(b, cy);
    expect(new Set(tr.nodes.map((n) => n.id)).size).toBe(tr.nodes.length);
    expect(tr.nodes.length).toBeLessThanOrEqual(3);
  });
});
