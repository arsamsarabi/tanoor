import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { VISIBILITIES, type Visibility } from '@tanoor/core/instance';
import { repo } from '@tanoor/db';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';

type Comment = {
  id: string;
  text: string;
  hidden: boolean;
  mine: boolean;
  upvoteCount: number;
  downvoteCount: number;
  myVote: number;
  canDelete: boolean;
  replies: Comment[];
};
type Overview = { upvoteCount: number; downvoteCount: number; myVote: number; canEngage: boolean; comments: Comment[] };

describe.skipIf(!testDatabaseUrl)('comments and votes on shared recipes', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let admin = '';
  let ann = ''; // the cook
  let bob = ''; // follows Ann
  let cy = ''; // a stranger
  const ids: Record<string, string> = {};

  const make = async (visibility: Visibility, name = `Recipe ${visibility}`): Promise<string> => {
    const res = await api.call('POST', '/recipes', ann, recipeBody({ name }));
    const { id } = (await res.json()) as { id: string };
    if (visibility !== 'private')
      expect((await api.call('PUT', `/recipes/${id}/visibility`, ann, { visibility })).status).toBe(200);
    return id;
  };
  const read = (id: string, cookie: string): Promise<Response> => api.call('GET', `/engagement/recipes/${id}`, cookie);
  const overview = async (id: string, cookie: string): Promise<Overview> => (await read(id, cookie)).json() as never;
  const say = (id: string, cookie: string, text: string, parentId: string | null = null): Promise<Response> =>
    api.call('POST', `/engagement/recipes/${id}/comments`, cookie, { text, parentId });
  const firstComment = async (id: string, cookie = ann): Promise<Comment> => {
    const c = (await overview(id, cookie)).comments[0];
    if (!c) throw new Error('no comment');
    return c;
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    admin = await api.signUp('Admin');
    ann = await api.signUp('Ann');
    bob = await api.signUp('Bob');
    cy = await api.signUp('Cy');
    await repo.updateInstanceSettings(t.db, { exploreSignedOut: true, reportButton: true });
    expect((await api.call('PATCH', '/me/profile', ann, { handle: 'ann', profilePublic: true })).status).toBe(200);
    for (const v of VISIBILITIES) ids[v] = await make(v);
  });
  afterAll(() => t.drop());

  test('with social off nothing here is available, and the page says so with a 403', async () => {
    expect((await read(ids.public as string, bob)).status).toBe(403);
    expect((await say(ids.public as string, bob, 'hi')).status).toBe(403);
    await repo.updateInstanceSettings(t.db, { social: true });
    expect((await api.call('POST', '/social/follows', bob, { handle: 'ann' })).status).toBe(204);
  });

  // The whole access rule, once per visibility: who may read and who may write.
  const WHO = {
    private: {
      read: { owner: 404, follower: 404, stranger: 404, visitor: 404 },
      write: { owner: 404, follower: 404, stranger: 404 },
    },
    followers: {
      read: { owner: 200, follower: 200, stranger: 404, visitor: 404 },
      write: { owner: 204, follower: 204, stranger: 404 },
    },
    unlisted: {
      read: { owner: 200, follower: 200, stranger: 200, visitor: 200 },
      write: { owner: 204, follower: 204, stranger: 204 },
    },
    public: {
      read: { owner: 200, follower: 200, stranger: 200, visitor: 200 },
      write: { owner: 204, follower: 204, stranger: 204 },
    },
  } as const satisfies Record<Visibility, unknown>;

  test('reading and writing follow the recipe visibility, and every visibility has an expectation', async () => {
    expect(Object.keys(WHO).sort()).toEqual([...VISIBILITIES].sort());
    const cookies = { owner: ann, follower: bob, stranger: cy, visitor: '' } as const;
    for (const v of VISIBILITIES) {
      const id = ids[v] as string;
      for (const [who, expected] of Object.entries(WHO[v].read)) {
        expect([v, who, (await read(id, cookies[who as keyof typeof cookies])).status]).toEqual([v, who, expected]);
      }
      for (const [who, expected] of Object.entries(WHO[v].write)) {
        const res = await say(id, cookies[who as keyof typeof cookies], `from ${who}`);
        expect([v, who, res.status]).toEqual([v, who, expected]);
      }
      expect((await say(id, '', 'hello')).status).toBe(401);
    }
  });

  test('replies are one level deep, on the same recipe, and nest in the list', async () => {
    const id = await make('public', 'Reply soup');
    expect((await say(id, bob, 'A question')).status).toBe(204);
    const top = await firstComment(id);
    expect((await say(id, ann, 'An answer', top.id)).status).toBe(204);
    expect((await say(id, cy, 'Too deep', ((await firstComment(id)).replies[0] as Comment).id)).status).toBe(400);
    expect((await say(ids.public as string, cy, 'Wrong recipe', top.id)).status).toBe(404);
    expect((await say(id, cy, 'x'.repeat(2001))).status).toBe(400);
    expect((await say(id, cy, '   ')).status).toBe(400);
    const shown = await firstComment(id, '');
    expect([shown.text, shown.replies.map((r) => r.text)]).toEqual(['A question', ['An answer']]);
  });

  test('the author, the recipe owner and the admin may delete; anyone else gets a 404; replies go too', async () => {
    const id = await make('public', 'Delete soup');
    await say(id, bob, 'Mine');
    await say(id, cy, 'Not mine');
    const [first, second] = [...(await overview(id, ann)).comments].reverse() as [Comment, Comment];
    await say(id, cy, 'A reply', first.id);
    expect((await api.call('DELETE', `/engagement/comments/${first.id}`, cy)).status).toBe(404);
    expect((await api.call('DELETE', `/engagement/comments/${first.id}`, bob)).status).toBe(204);
    expect((await api.call('DELETE', `/engagement/comments/${second.id}`, ann)).status).toBe(204);
    expect((await overview(id, ann)).comments).toEqual([]);
    expect(
      Number((await t.pool.query('select count(*) from recipe_comments where recipe_id = $1', [id])).rows[0].count),
    ).toBe(0);
    await say(id, cy, 'Admin removes this');
    expect((await api.call('DELETE', `/engagement/comments/${(await firstComment(id)).id}`, admin)).status).toBe(204);
  });

  test('votes: one per person, changeable, never on your own, and counted on recipes and comments', async () => {
    const id = await make('public', 'Vote soup');
    await say(id, bob, 'Vote on me');
    const c = await firstComment(id);
    const vote = (path: string, cookie: string, value: number): Promise<Response> =>
      api.call('PUT', path, cookie, { value });
    expect((await vote(`/engagement/comments/${c.id}/vote`, cy, 1)).status).toBe(204);
    expect((await vote(`/engagement/comments/${c.id}/vote`, ann, -1)).status).toBe(204);
    expect((await vote(`/engagement/comments/${c.id}/vote`, bob, 1)).status).toBe(400);
    expect((await vote(`/engagement/comments/${c.id}/vote`, '', 1)).status).toBe(401);
    let seen = await firstComment(id, cy);
    expect([seen.upvoteCount, seen.downvoteCount, seen.myVote]).toEqual([1, 1, 1]);
    await vote(`/engagement/comments/${c.id}/vote`, cy, -1);
    seen = await firstComment(id, cy);
    expect([seen.upvoteCount, seen.downvoteCount, seen.myVote]).toEqual([0, 2, -1]);
    await vote(`/engagement/comments/${c.id}/vote`, cy, 0);
    expect((await firstComment(id, cy)).myVote).toBe(0);
    expect((await api.call('PUT', `/engagement/comments/${c.id}/vote`, cy, { value: 5 })).status).toBe(400);
    expect((await vote(`/engagement/recipes/${id}/vote`, bob, 1)).status).toBe(204);
    expect((await vote(`/engagement/recipes/${id}/vote`, cy, -1)).status).toBe(204);
    expect((await vote(`/engagement/recipes/${id}/vote`, ann, 1)).status).toBe(400);
    expect(await overview(id, bob)).toMatchObject({ upvoteCount: 1, downvoteCount: 1, myVote: 1 });
    // A private or followers-only recipe takes no vote from someone who can't read it.
    expect((await vote(`/engagement/recipes/${ids.followers}/vote`, cy, 1)).status).toBe(404);
    expect((await vote(`/engagement/recipes/${ids.private}/vote`, bob, 1)).status).toBe(404);
  });

  test('a block between a cook and the recipe owner keeps them out, and hides their comments from the blocker', async () => {
    const id = await make('public', 'Block soup');
    const eve = await api.signUp('Eve'); // fresh, so the comment limit isn't the thing that answers
    await say(id, eve, 'Eve was here');
    const cyId = ((await t.pool.query("select id from users where name = 'Eve'")).rows[0] as { id: string }).id;
    expect((await api.call('POST', '/social/blocks', ann, { userId: cyId })).status).toBe(204);
    expect((await say(id, eve, 'Again')).status).toBe(404);
    expect((await overview(id, eve)).canEngage).toBe(false);
    expect((await overview(id, bob)).canEngage).toBe(true);
    expect((await overview(id, ann)).comments).toEqual([]); // Ann blocked Eve: she doesn't see Eve's comment
    expect((await overview(id, bob)).comments).toHaveLength(1);
    expect((await api.call('DELETE', `/social/blocks/${cyId}`, ann)).status).toBe(204);
  });

  test('an admin can hide a comment: only its author still sees it, the queue lists it, and it can come back', async () => {
    const id = await make('public', 'Hide soup');
    await say(id, bob, 'Rude words');
    const c = await firstComment(id);
    expect((await api.call('PUT', `/admin/comments/${c.id}/hidden`, ann, { hidden: true })).status).toBe(403);
    expect((await api.call('PUT', `/admin/comments/${c.id}/hidden`, admin, { hidden: true })).status).toBe(204);
    expect((await overview(id, cy)).comments).toEqual([]);
    expect((await overview(id, '')).comments).toEqual([]);
    expect((await firstComment(id, bob)).hidden).toBe(true);
    expect((await api.call('PUT', `/engagement/comments/${c.id}/vote`, cy, { value: 1 })).status).toBe(404);
    const queue = (await (await api.call('GET', '/admin/comments', admin)).json()) as {
      comment: { id: string };
      hidden: boolean;
    }[];
    expect(queue.map((q) => [q.comment.id, q.hidden])).toContainEqual([c.id, true]);
    expect((await api.call('GET', '/admin/comments', ann)).status).toBe(403);
    expect((await api.call('PUT', `/admin/comments/${c.id}/hidden`, admin, { hidden: false })).status).toBe(204);
    expect((await overview(id, cy)).comments).toHaveLength(1);
  });

  test('reports: a reader may report once, never their own comment, and an admin closes them', async () => {
    const id = await make('public', 'Report soup');
    await say(id, bob, 'Spammy');
    const c = await firstComment(id);
    const report = (cookie: string): Promise<Response> =>
      api.call('POST', `/engagement/comments/${c.id}/report`, cookie, { reason: 'spam', note: 'ads' });
    expect((await report(bob)).status).toBe(400);
    expect((await report(cy)).status).toBe(204);
    expect((await report(cy)).status).toBe(204);
    expect(
      Number((await t.pool.query('select count(*) from comment_reports where comment_id = $1', [c.id])).rows[0].count),
    ).toBe(1);
    const open = async (): Promise<number> =>
      (
        (await (await api.call('GET', '/admin/comments', admin)).json()) as {
          comment: { id: string };
          openReports: number;
        }[]
      ).find((q) => q.comment.id === c.id)?.openReports ?? 0;
    expect(await open()).toBe(1);
    expect((await api.call('POST', `/engagement/comments/${c.id}/dismiss`, admin)).status).toBe(404);
    expect((await api.call('POST', `/admin/comments/${c.id}/dismiss`, admin)).status).toBe(204);
    expect(await open()).toBe(0);
    await repo.updateInstanceSettings(t.db, { reportButton: false });
    expect((await report(cy)).status).toBe(403);
    await repo.updateInstanceSettings(t.db, { reportButton: true });
  });

  test('a recipe an admin hid takes no engagement from anyone but its owner, and none is possible there', async () => {
    const id = await make('public', 'Hidden soup');
    expect((await api.call('PUT', `/admin/recipes/${id}/hidden`, admin, { hidden: true })).status).toBe(204);
    expect((await read(id, cy)).status).toBe(404);
    expect((await say(id, ann, 'Owner on hidden')).status).toBe(404);
  });

  test('a flood of comments is refused', async () => {
    const id = await make('public', 'Flood soup');
    const codes: number[] = [];
    for (let i = 0; i < 14; i++) codes.push((await say(id, admin, `Comment ${i}`)).status);
    expect(codes).toContain(429);
  });

  test('deleting a cook takes their comments and votes with them', async () => {
    const id = await make('public', 'Leaving soup');
    const dee = await api.signUp('Dee');
    await say(id, dee, 'Goodbye');
    await api.call('PUT', `/engagement/recipes/${id}/vote`, dee, { value: 1 });
    expect((await api.call('POST', '/auth/delete-user', dee, { password: 'correct horse battery' })).status).toBe(200);
    expect(await overview(id, ann)).toMatchObject({ comments: [], upvoteCount: 0 });
  });

  test('reviews: 1 to 5 stars with optional words, one per cook, never on your own recipe, averaged', async () => {
    const id = await make('public', 'Review soup');
    const rate = (cookie: string, body: unknown): Promise<Response> =>
      api.call('PUT', `/engagement/recipes/${id}/review`, cookie, body);
    expect((await rate(ann, { rating: 5, text: null })).status).toBe(400);
    expect((await rate('', { rating: 5, text: null })).status).toBe(401);
    expect((await rate(bob, { rating: 0, text: null })).status).toBe(400);
    expect((await rate(bob, { rating: 6, text: null })).status).toBe(400);
    expect((await rate(bob, { rating: 4, text: 'x'.repeat(2001) })).status).toBe(400);
    expect((await rate(bob, { rating: 4, text: '  Nice  ' })).status).toBe(204);
    expect((await rate(cy, { rating: 5, text: '   ' })).status).toBe(204);
    expect((await rate(bob, { rating: 3, text: 'Fine' })).status).toBe(204); // replaces, not adds
    const seen = (await (await read(id, bob)).json()) as {
      ratingCount: number;
      ratingValue: number;
      canReview: boolean;
      reviews: { rating: number; text: string | null; mine: boolean }[];
    };
    expect([seen.ratingCount, seen.ratingValue, seen.canReview]).toEqual([2, 4, true]);
    expect(seen.reviews.map((r) => [r.rating, r.text, r.mine]).sort()).toEqual([
      [3, 'Fine', true],
      [5, null, false],
    ]);
    expect(((await (await read(id, ann)).json()) as { canReview: boolean }).canReview).toBe(false);
    expect((await api.call('DELETE', `/engagement/recipes/${id}/review`, bob)).status).toBe(204);
    expect(((await (await read(id, '')).json()) as { ratingCount: number }).ratingCount).toBe(1);
    // Reading and writing follow the recipe visibility, like comments.
    expect(
      (await api.call('PUT', `/engagement/recipes/${ids.followers}/review`, cy, { rating: 5, text: null })).status,
    ).toBe(404);
    expect(
      (await api.call('PUT', `/engagement/recipes/${ids.private}/review`, bob, { rating: 5, text: null })).status,
    ).toBe(404);
    expect(
      (await api.call('PUT', `/engagement/recipes/${ids.followers}/review`, bob, { rating: 5, text: null })).status,
    ).toBe(204);
  });

  test('rating words can be reported, hidden by the admin (left out of the average), dismissed and removed', async () => {
    const id = await make('public', 'Rated soup');
    expect(
      (await api.call('PUT', `/engagement/recipes/${id}/review`, bob, { rating: 1, text: 'Spam spam' })).status,
    ).toBe(204);
    await api.call('PUT', `/engagement/recipes/${id}/review`, cy, { rating: 5, text: null });
    type Seen = { ratingCount: number; ratingValue: number; reviews: { id: string; mine: boolean; hidden: boolean }[] };
    const seen = async (cookie: string): Promise<Seen> => (await read(id, cookie)).json() as never;
    const bobs = (await seen(bob)).reviews.find((r) => r.mine) as { id: string };
    const report = (cookie: string): Promise<Response> =>
      api.call('POST', `/engagement/reviews/${bobs.id}/report`, cookie, { reason: 'spam', note: null });
    expect((await report(bob)).status).toBe(400);
    expect((await report('')).status).toBe(401);
    expect((await report(cy)).status).toBe(204);
    const queue = async (): Promise<{ review: { id: string }; hidden: boolean; openReports: number }[]> =>
      (await api.call('GET', '/admin/reviews', admin)).json() as never;
    expect((await queue()).find((q) => q.review.id === bobs.id)?.openReports).toBe(1);
    expect((await api.call('GET', '/admin/reviews', ann)).status).toBe(403);
    expect((await api.call('PUT', `/admin/reviews/${bobs.id}/hidden`, admin, { hidden: true })).status).toBe(204);
    const other = await seen(cy);
    expect([other.ratingCount, other.ratingValue, other.reviews.length]).toEqual([1, 5, 1]);
    expect((await seen(bob)).reviews.find((r) => r.mine)?.hidden).toBe(true);
    expect((await report(cy)).status).toBe(404); // can't see it any more
    expect((await queue()).find((q) => q.review.id === bobs.id)?.hidden).toBe(true);
    expect((await api.call('PUT', `/admin/reviews/${bobs.id}/hidden`, admin, { hidden: false })).status).toBe(204);
    expect((await seen(cy)).ratingCount).toBe(2);
    expect((await api.call('POST', `/admin/reviews/${bobs.id}/dismiss`, admin)).status).toBe(204);
    expect((await api.call('DELETE', `/admin/reviews/${bobs.id}`, admin)).status).toBe(204);
    expect((await seen(cy)).ratingCount).toBe(1);
  });
});
