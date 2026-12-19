import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { PantryReminders } from './PantryReminders';

test('turning it on saves a lead time; changing the days saves again; turning it off saves null', async () => {
  const fake = fakeApi({
    '/api/me/pantry-reminders': async (req: Request) =>
      Response.json(req.method === 'PUT' ? await req.json() : { days: null }),
    '/api/pantry/expiring': () => Response.json({ days: 3, items: [] }),
  });
  renderWithProviders(<PantryReminders />);
  const on = await screen.findByRole('switch', { name: 'Email me before pantry items expire' });
  await userEvent.click(on);
  const days = screen.getByRole('spinbutton', { name: 'Days ahead' });
  await waitFor(() => expect(on.getAttribute('aria-checked')).toBe('true'));
  await userEvent.clear(days);
  await userEvent.type(days, '7');
  await waitFor(() => expect(on.getAttribute('aria-checked')).toBe('true'));
  await userEvent.click(on);
  await waitFor(() => expect(on.getAttribute('aria-checked')).toBe('false'));
  const puts = await Promise.all(fake.requests.filter((r) => r.method === 'PUT').map((r) => r.clone().json()));
  expect(puts[0]).toEqual({ days: 3 });
  expect(puts).toContainEqual({ days: 7 });
  expect(puts.at(-1)).toEqual({ days: null });
});
