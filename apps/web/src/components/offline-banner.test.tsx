import { afterEach, expect, test } from 'bun:test';
import { act, screen } from '@testing-library/react';
import { renderWithProviders } from '@/testing';
import { OfflineBanner } from './offline-banner';

const setOnline = (value: boolean): void => {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true });
  window.dispatchEvent(new Event(value ? 'online' : 'offline'));
};
afterEach(() => setOnline(true));

test('says nothing online; offline it announces that edits need a connection and links to saved recipes', async () => {
  renderWithProviders(<OfflineBanner />);
  const status = await screen.findByRole('status');
  expect(status.textContent).toBe('');
  act(() => setOnline(false));
  expect(status.textContent).toContain('edits need a connection');
  expect(screen.getByRole('link', { name: 'Saved on this device' }).getAttribute('href')).toBe('/offline');
  act(() => setOnline(true));
  expect(status.textContent).toBe('');
});
