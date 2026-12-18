import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { PublicProfilePage } from './PublicProfilePage';

const recipe = (name: string): Record<string, unknown> => ({
  id: crypto.randomUUID(),
  name,
  image: null,
  visibility: 'public',
  totalTime: 'PT30M',
  suitableForDiet: [],
  allergens: [],
  author: { name: 'Ada Lovelace' },
  isFavourite: false,
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: '2026-12-06T10:00:00.000Z',
  favouriteCount: 0,
  adaptationCount: 0,
});
const ada = { handle: 'ada', name: 'Ada Lovelace', bio: 'Stews and flatbread.', image: null };

test('shows the cook, their bio and their public recipes to a visitor', async () => {
  fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/profiles/ada': () => Response.json(ada),
    '/api/profiles/ada/recipes': () => Response.json({ items: [recipe('Pilau'), recipe('Dal')], nextOffset: null }),
  });
  renderWithProviders(<PublicProfilePage handle="ada" />);
  expect(await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeTruthy();
  expect(screen.getByText('Stews and flatbread.')).toBeTruthy();
  expect(screen.getByText('@ada')).toBeTruthy();
  expect(await screen.findAllByRole('listitem')).toHaveLength(2);
  expect(screen.queryByRole('button', { name: 'Add to favourites' })).toBeNull();
});

test('says so when the cook has no public recipes', async () => {
  fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/profiles/ada': () => Response.json(ada),
    '/api/profiles/ada/recipes': () => Response.json({ items: [], nextOffset: null }),
  });
  renderWithProviders(<PublicProfilePage handle="ada" />);
  expect(await screen.findByText("Ada Lovelace hasn't made any recipes public yet.")).toBeTruthy();
});

test('a page that is off or does not exist says there is nothing here', async () => {
  fakeApi({ '/api/auth/get-session': signedOut, '/api/profiles/nobody': () => jsonError(404, 'No such cook.') });
  renderWithProviders(<PublicProfilePage handle="nobody" />);
  expect(await screen.findByText(/There is no page here/)).toBeTruthy();
});

const signedIn = (): Response => Response.json({ user: { id: '1', name: 'Bob' }, session: {} });
const none = (): Response => Response.json({ items: [], nextOffset: null });

test('a signed-in cook follows and unfollows from the page, and the button says which', async () => {
  let following = false;
  const net = fakeApi({
    '/api/auth/get-session': signedIn,
    '/api/instance': () => Response.json(instanceBody({ social: true })),
    '/api/profiles/ada': () => Response.json({ ...ada, viewer: { self: false, following, blocked: false } }),
    '/api/profiles/ada/recipes': none,
    '/api/social/follows': () => {
      following = true;
      return new Response(null, { status: 204 });
    },
    '/api/social/follows/ada': () => {
      following = false;
      return new Response(null, { status: 204 });
    },
  });
  renderWithProviders(<PublicProfilePage handle="ada" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Follow' }));
  const on = await screen.findByRole('button', { name: 'Following' });
  expect(on.getAttribute('aria-pressed')).toBe('true');
  expect(await net.requests.find((r) => r.method === 'POST')?.json()).toEqual({ handle: 'ada' });
  await userEvent.click(on);
  expect(await screen.findByRole('button', { name: 'Follow' })).toBeTruthy();
  expect(net.requests.some((r) => r.method === 'DELETE')).toBe(true);
});

test('blocking asks first, then sends the cook to the block list', async () => {
  const net = fakeApi({
    '/api/auth/get-session': signedIn,
    '/api/instance': () => Response.json(instanceBody({ social: true })),
    '/api/profiles/ada': () => Response.json({ ...ada, viewer: { self: false, following: false, blocked: false } }),
    '/api/profiles/ada/recipes': none,
    '/api/social/blocks': () => new Response(null, { status: 204 }),
  });
  renderWithProviders(<PublicProfilePage handle="ada" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Block' }));
  expect(net.requests.some((r) => r.method === 'POST')).toBe(false);
  const dialog = await screen.findByRole('alertdialog', { name: 'Block Ada Lovelace?' });
  await userEvent.click(within(dialog).getByRole('button', { name: 'Block' }));
  expect(await net.requests.find((r) => r.method === 'POST')?.json()).toEqual({ handle: 'ada' });
});

test('there is nothing to follow on your own page, for a visitor, with social off, or after a block', async () => {
  const cases: [string, Record<string, unknown> | null, boolean][] = [
    ['your own page', { self: true, following: false, blocked: false }, true],
    ['a visitor', null, true],
    ['social off', { self: false, following: false, blocked: false }, false],
  ];
  for (const [, viewer, social] of cases) {
    fakeApi({
      '/api/auth/get-session': signedIn,
      '/api/instance': () => Response.json(instanceBody({ social })),
      '/api/profiles/ada': () => Response.json({ ...ada, viewer }),
      '/api/profiles/ada/recipes': none,
    });
    const view = renderWithProviders(<PublicProfilePage handle="ada" />);
    await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' });
    expect(screen.queryByRole('button', { name: 'Follow' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Block' })).toBeNull();
    view.unmount();
  }
  fakeApi({
    '/api/auth/get-session': signedIn,
    '/api/instance': () => Response.json(instanceBody({ social: true })),
    '/api/profiles/ada': () => Response.json({ ...ada, viewer: { self: false, following: false, blocked: true } }),
    '/api/profiles/ada/recipes': none,
  });
  renderWithProviders(<PublicProfilePage handle="ada" />);
  expect(await screen.findByText(/You blocked this cook/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Follow' })).toBeNull();
});
