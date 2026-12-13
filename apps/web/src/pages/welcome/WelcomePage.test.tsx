import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type FakeApi, fakeApi, instanceBody, jsonError, renderWithProviders } from '@/testing';
import { WelcomePage } from './WelcomePage';

const empty = { suitableForDiet: [], allergens: [], measurement: null };

const api = (preferences: () => Response = () => Response.json(empty)): FakeApi =>
  fakeApi({
    '/api/instance': () => Response.json(instanceBody()),
    '/api/auth/get-session': () => Response.json({ user: { id: '1', name: 'Ada' }, session: {} }),
    '/api/me/preferences': preferences,
    '/api/me/onboarding': () => Response.json({ done: true }),
  });

const saved = async (fake: FakeApi): Promise<unknown> => {
  const put = fake.requests.find((r) => r.method === 'PUT' && r.url.endsWith('/api/me/onboarding'));
  return put?.clone().json();
};

test('two steps: how you cook, then the ways to a first recipe', async () => {
  const fake = api();
  const { router } = renderWithProviders(<WelcomePage />, { route: '/welcome' });
  expect(await screen.findByRole('heading', { level: 1, name: 'How you cook' })).toBeTruthy();
  expect(await screen.findByText('Choose allergens')).toBeTruthy();

  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  const title = screen.getByRole('heading', { level: 1, name: 'Your first recipe' });
  expect(document.activeElement).toBe(title);
  expect(screen.getByRole('link', { name: 'Import from a link' }).getAttribute('href')).toBe('/recipes/import');
  expect(await saved(fake)).toBeUndefined();

  await userEvent.click(screen.getByRole('link', { name: 'Write it yourself' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/recipes/new'));
  await waitFor(async () => expect(await saved(fake)).toEqual({ done: true }));
});

test('skipping sets the flag and goes home, even when preferences cannot load', async () => {
  const fake = api(() => jsonError(500, 'broken'));
  const { router } = renderWithProviders(<WelcomePage />, { route: '/welcome' });
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Skip welcome' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  await waitFor(async () => expect(await saved(fake)).toEqual({ done: true }));
});
