import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import { fakeApi, jsonError, renderWithProviders, signedOut } from '@/testing';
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
