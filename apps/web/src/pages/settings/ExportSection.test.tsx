import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import { fakeApi, renderWithProviders } from '@/testing';
import { PreferencesPage } from './PreferencesPage';

test('Preferences offers the export as a download link and says what is inside', async () => {
  fakeApi({ '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [] }) });
  renderWithProviders(<PreferencesPage />);
  const link = await screen.findByRole('link', { name: 'Export my recipes' });
  expect(link.getAttribute('href')).toBe('/api/me/export');
  expect(link.hasAttribute('download')).toBe(true);
  expect(screen.getByRole('heading', { name: 'Export my recipes' })).toBeTruthy();
  expect(screen.getByText(/original photos/)).toBeTruthy();
});

test('the backup panel is not on the preferences page', async () => {
  fakeApi({ '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [] }) });
  renderWithProviders(<PreferencesPage />);
  await screen.findByRole('link', { name: 'Export my recipes' });
  expect(screen.queryByText('Backup and restore')).toBeNull();
});
