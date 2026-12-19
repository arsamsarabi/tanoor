import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import { fakeApi, renderWithProviders } from '@/testing';
import { ExpiringPanel } from './ExpiringPanel';

const item = (id: string, name: string, expires: string, isOwn = true): object => ({
  id,
  listId: '11111111-1111-4111-8111-111111111111',
  name,
  expires,
  location: null,
  ownerName: 'Bo',
  isOwn,
});

test('lists expired and soon items, naming whose pantry a shared one is in', async () => {
  fakeApi({
    '/api/pantry/expiring': () =>
      Response.json({ days: 3, items: [item('a', 'Old milk', '2000-01-01'), item('b', 'Jam', '2999-01-01', false)] }),
  });
  renderWithProviders(<ExpiringPanel />);
  const panel = await screen.findByRole('region', { name: '2 items to use up' });
  expect(within(panel).getByText(/Expired/)).toBeTruthy();
  expect(within(panel).getByText("Bo's pantry")).toBeTruthy();
});

test('draws nothing when nothing is due', async () => {
  const fake = fakeApi({ '/api/pantry/expiring': () => Response.json({ days: 3, items: [] }) });
  renderWithProviders(<ExpiringPanel />);
  await waitFor(() => expect(fake.requests.length).toBe(1));
  expect(screen.queryByRole('region')).toBeNull();
});
