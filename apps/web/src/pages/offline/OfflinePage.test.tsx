import { beforeEach, expect, test } from 'bun:test';
import type { Schemas } from '@tanoor/api-client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { offline } from '@/services';
import { fakeApi, renderWithProviders } from '@/testing';
import { OfflinePage } from './OfflinePage';

const recipe = (id: string, name: string): Schemas['Recipe'] =>
  ({ id, name, image: null, gallery: [], recipeInstructions: [] }) as unknown as Schemas['Recipe'];

const signedIn = (): Response => Response.json({ user: { id: 'u1', name: 'Ada', emailVerified: true }, session: {} });

beforeEach(async () => {
  await offline.wipe();
  await offline.noteSession('u1');
  fakeApi({ '/api/auth/get-session': signedIn });
});

test('empty: says nothing is saved yet', async () => {
  renderWithProviders(<OfflinePage />);
  expect(await screen.findByText('Nothing saved yet')).toBeTruthy();
});

test('lists saved recipes with their state; Remove deletes one and updates the list', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('a', 'Pancakes') });
  await offline.save({ userId: 'u1', recipe: recipe('b', 'Soup') });
  await offline.setPinned('b', true);
  renderWithProviders(<OfflinePage />);
  const items = await screen.findAllByRole('listitem');
  expect(items).toHaveLength(2);
  const soup = items.find((li: HTMLElement) => li.textContent?.includes('Soup')) as HTMLElement;
  expect(within(soup).getByText('Kept offline')).toBeTruthy();
  const pancakes = items.find((li: HTMLElement) => li.textContent?.includes('Pancakes')) as HTMLElement;
  expect(within(pancakes).getByText('Recently opened')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Remove Pancakes from this device' }));
  await waitFor(() => expect(screen.queryByText('Pancakes')).toBeNull());
  expect(await offline.get('u1', 'a')).toBeNull();
  expect(await offline.get('u1', 'b')).not.toBeNull();
});

test('Remove all asks first, then empties the device', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('a', 'Pancakes') });
  renderWithProviders(<OfflinePage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Remove all' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(await offline.list('u1')).toHaveLength(1);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Remove all' }));
  expect(await screen.findByText('Nothing saved yet')).toBeTruthy();
  expect(await offline.list('u1')).toEqual([]);
});

test('install: help line where the browser never offers the prompt', async () => {
  renderWithProviders(<OfflinePage />);
  expect(await screen.findByText(/Add to Home Screen/)).toBeTruthy();
});

test('after Remove the heading has focus, so focus is not lost with the removed row', async () => {
  await offline.save({ userId: 'u1', recipe: recipe('a', 'Pancakes') });
  renderWithProviders(<OfflinePage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Remove Pancakes from this device' }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })));
});
