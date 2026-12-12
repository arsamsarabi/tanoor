import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { PreferencesPage } from './PreferencesPage';

test('shows saved choices, saves changes and carries the disclaimer', async () => {
  const fake = fakeApi({
    '/api/me/preferences': async (req: Request) =>
      Response.json(req.method === 'PUT' ? await req.json() : { suitableForDiet: ['VeganDiet'], allergens: [] }),
  });
  renderWithProviders(<PreferencesPage />);
  const vegan = await screen.findByRole('checkbox', { name: 'Vegan' });
  expect(vegan.getAttribute('aria-checked')).toBe('true');
  expect(screen.getByText(/They are not a guarantee/)).toBeTruthy();
  expect(screen.getByRole('group', { name: 'Allergens I avoid' })).toBeTruthy();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Peanuts' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save preferences' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Saved.'));
  expect(await fake.requests.find((r) => r.method === 'PUT')?.json()).toEqual({
    suitableForDiet: ['VeganDiet'],
    allergens: ['peanuts'],
  });
});

test('a load failure offers Try again', async () => {
  let fail = true;
  fakeApi({
    '/api/me/preferences': () =>
      fail ? Response.json({ error: 'down' }, { status: 500 }) : Response.json({ suitableForDiet: [], allergens: [] }),
  });
  renderWithProviders(<PreferencesPage />);
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load your preferences.");
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('checkbox', { name: 'Vegan' })).toBeTruthy();
});

test('choosing a dark palette switches it at once and keeps it for this browser', async () => {
  fakeApi({ '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [] }) });
  renderWithProviders(<PreferencesPage />);
  const dark = await screen.findByRole('region', { name: 'Dark' });
  await userEvent.click(within(dark).getByRole('radio', { name: 'Ember' }));
  expect(document.documentElement.dataset.palette).toBe('ember-dark');
  expect(localStorage.getItem('tanoor-palette')).toBe('ember-dark');
  localStorage.clear();
  document.documentElement.removeAttribute('data-palette');
});

test('Save stays off with a reason until a choice changes, then flags it as unsaved', async () => {
  fakeApi({ '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [] }) });
  renderWithProviders(<PreferencesPage />);
  const save = (await screen.findByRole('button', { name: 'Save preferences' })) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  expect(screen.getByText('No changes to save')).toBeTruthy();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Vegan' }));
  expect(save.disabled).toBe(false);
  expect(screen.getByText('Unsaved changes')).toBeTruthy();
});
