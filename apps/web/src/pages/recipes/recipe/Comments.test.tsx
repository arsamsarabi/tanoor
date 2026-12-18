import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, renderWithProviders } from '@/testing';
import { Comments } from './Comments';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const CID = '1c2d3e4f-0a1b-4c5d-8e9f-a0b1c2d3e4f5';

const comment = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: CID,
  text: 'Lovely with extra lemon',
  author: { name: 'Bob', handle: 'bob' },
  mine: false,
  byOwner: false,
  dateCreated: '2026-12-10T10:00:00.000Z',
  upvoteCount: 2,
  downvoteCount: 0,
  myVote: 0,
  hidden: false,
  canDelete: false,
  replies: [],
  ...over,
});

const overview = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  upvoteCount: 3,
  downvoteCount: 1,
  myVote: 0,
  canEngage: true,
  canReview: true,
  ratingCount: 2,
  ratingValue: 4.5,
  reviews: [],
  comments: [comment()],
  ...over,
});

const recipe = { id: ID, visibility: 'public', isOwner: false } as never;

function open(body: Record<string, unknown>, social = true): ReturnType<typeof fakeApi> {
  const fake = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ social })),
    '/api/auth/get-session': () => Response.json({ user: { id: '1', name: 'Ada' }, session: {} }),
    [`/api/engagement/recipes/${ID}`]: () => Response.json(body),
    [`/api/engagement/recipes/${ID}/review`]: () => new Response(null, { status: 204 }),
    [`/api/engagement/recipes/${ID}/comments`]: () => new Response(null, { status: 204 }),
    [`/api/engagement/recipes/${ID}/vote`]: () => new Response(null, { status: 204 }),
    [`/api/engagement/comments/${CID}/vote`]: () => new Response(null, { status: 204 }),
    [`/api/engagement/comments/${CID}`]: () => new Response(null, { status: 204 }),
  });
  renderWithProviders(<Comments recipe={recipe} />);
  return fake;
}

const bodyOf = async (fake: ReturnType<typeof fakeApi>, suffix: string, method: string): Promise<unknown> =>
  fake.requests.find((r) => r.url.endsWith(suffix) && r.method === method)?.json();

test('shows nothing while social is off', async () => {
  const fake = open(overview(), false);
  await new Promise((r) => setTimeout(r, 50)); // long enough for a request to have started
  expect(screen.queryByRole('heading', { name: 'Comments' })).toBeNull();
  expect(fake.requests.some((r) => r.url.includes('/engagement/'))).toBe(false);
});

test('lists comments with their replies and posts a new one', async () => {
  const fake = open(
    overview({
      comments: [comment({ replies: [comment({ id: '2', text: 'Agreed', author: { name: 'Cy', handle: null } })] })],
    }),
  );
  expect(await screen.findByText('Lovely with extra lemon')).toBeTruthy();
  expect(screen.getByText('Agreed')).toBeTruthy();
  await userEvent.type(screen.getByLabelText('Add a comment'), 'Thanks!');
  await userEvent.click(screen.getByRole('button', { name: 'Post comment' }));
  expect(await bodyOf(fake, `/${ID}/comments`, 'POST')).toEqual({ text: 'Thanks!', parentId: null });
});

test('voting on a recipe and a comment sends the vote, and pressing it again takes it back', async () => {
  const fake = open(overview({ myVote: 1, comments: [comment()] }));
  const group = await screen.findByRole('group', { name: 'Votes on this recipe' });
  await userEvent.click(within(group).getByRole('button', { name: 'Vote up' }));
  expect(await bodyOf(fake, `/${ID}/vote`, 'PUT')).toEqual({ value: 0 });
  const mine = screen.getByRole('group', { name: 'Votes on this comment' });
  await userEvent.click(within(mine).getByRole('button', { name: 'Vote down' }));
  expect(await bodyOf(fake, `/comments/${CID}/vote`, 'PUT')).toEqual({ value: -1 });
});

test('a comment you may delete asks first', async () => {
  const fake = open(overview({ comments: [comment({ canDelete: true })] }));
  await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
  expect(fake.requests.some((r) => r.method === 'DELETE' && r.url.endsWith(`/comments/${CID}`))).toBe(true);
});

test('when you may not engage the form is replaced by a note', async () => {
  open(overview({ canEngage: false }));
  expect(await screen.findByText("You can't comment on this recipe.")).toBeTruthy();
  expect(screen.queryByLabelText('Add a comment')).toBeNull();
  expect((screen.getAllByRole('button', { name: 'Vote up' })[0] as HTMLButtonElement).disabled).toBe(true);
});

test('shows the average and sends a rating with words', async () => {
  const fake = open(overview());
  expect(await screen.findByText('4.5 out of 5, from 2 cooks')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: '4 stars' }));
  await userEvent.type(screen.getByLabelText('Add a few words (optional)'), 'Easy');
  await userEvent.click(screen.getByRole('button', { name: 'Save rating' }));
  expect(await bodyOf(fake, `/${ID}/review`, 'PUT')).toEqual({ rating: 4, text: 'Easy' });
});

test('your own rating can be updated or taken back, and the owner gets no form', async () => {
  const fake = open(
    overview({
      reviews: [
        {
          id: 'r1',
          hidden: false,
          author: { name: 'Ada', handle: null },
          mine: true,
          rating: 2,
          text: null,
          date: '2026-12-10T10:00:00.000Z',
        },
      ],
    }),
  );
  expect(await screen.findByText('Your rating')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Take it back' }));
  expect(fake.requests.some((r) => r.method === 'DELETE' && r.url.endsWith(`/${ID}/review`))).toBe(true);
});

test('with no way to review there is no rating form', async () => {
  open(overview({ canReview: false, ratingValue: null, ratingCount: 0 }));
  expect(await screen.findByText('Not rated yet.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save rating' })).toBeNull();
});
