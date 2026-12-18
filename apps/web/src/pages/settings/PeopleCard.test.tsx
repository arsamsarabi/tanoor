import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, renderWithProviders } from '@/testing';
import { PeopleCard } from './PeopleCard';

const social = {
  following: [{ handle: 'ada', name: 'Ada Lovelace' }],
  followerCount: 2,
  followers: [
    { id: 'u2', name: 'Bob' },
    { id: 'u3', name: 'Cy' },
  ],
  blocked: [{ id: 'u9', name: 'Dee' }],
};

test('lists whom you follow, who follows you and whom you blocked, and each can be acted on', async () => {
  const net = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ social: true })),
    '/api/social': () => Response.json(social),
    '/api/social/blocks': () => new Response(null, { status: 204 }),
    '/api/social/blocks/u9': () => new Response(null, { status: 204 }),
  });
  renderWithProviders(<PeopleCard />);
  expect(await screen.findByRole('link', { name: /Ada Lovelace/ })).toBeTruthy();
  expect(screen.getByText('2 cooks follow you')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Block Bob' }));
  expect(await net.requests.find((r) => r.method === 'POST')?.json()).toEqual({ userId: 'u2' });
  await userEvent.click(screen.getByRole('button', { name: 'Unblock Dee' }));
  expect(net.requests.some((r) => r.method === 'DELETE' && r.url.endsWith('/api/social/blocks/u9'))).toBe(true);
});

test('shows nothing while the instance has social off', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ social: false })),
    '/api/social': () => Response.json(social),
  });
  renderWithProviders(<PeopleCard />);
  await new Promise((done) => setTimeout(done, 100));
  expect(screen.queryByText(/Cooks you follow, cooks who follow you/)).toBeNull();
});
