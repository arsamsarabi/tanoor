import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { TokensPanel } from './TokensPanel';

const k = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Laptop',
  prefix: 'tnr_abcd',
  scopes: ['recipes:read', 'planner:write'],
  dateCreated: '2026-12-01T10:00:00.000Z',
  lastUsedAt: '2026-12-18T10:00:00.000Z',
  expiresAt: '2099-12-01T10:00:00.000Z',
  revokedAt: null,
  ownerName: 'Una',
  ownerHandle: 'una',
  requestsToday: 7,
  requestsThisMinute: 2,
  ...over,
});

test('lists tokens with owner, scopes and use, and no secret', async () => {
  fakeApi({ '/api/admin/api-tokens': () => Response.json({ total: 1, items: [k()] }) });
  renderWithProviders(<TokensPanel />);
  expect(await screen.findByText('Laptop')).toBeTruthy();
  expect(screen.getByText(/Una \(@una\) · recipes:read, planner:write/)).toBeTruthy();
  expect(screen.getByText(/7 requests today, 2 this minute/)).toBeTruthy();
  expect(screen.getByText(/Live/)).toBeTruthy();
});

test('revoking asks first, then revokes; a revoked token has no button', async () => {
  const net = fakeApi({
    '/api/admin/api-tokens': () =>
      Response.json({
        total: 2,
        items: [
          k(),
          k({ id: '22222222-2222-4222-8222-222222222222', name: 'Old', revokedAt: '2026-12-02T10:00:00.000Z' }),
        ],
      }),
    '/api/admin/api-tokens/11111111-1111-4111-8111-111111111111': () => new Response(null, { status: 204 }),
  });
  renderWithProviders(<TokensPanel />);
  expect(await screen.findByText('Old')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Revoke Old of Una' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Revoke Laptop of Una' }));
  expect(net.requests.some((r) => r.method === 'DELETE')).toBe(false);
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Revoke' }));
  expect(net.requests.some((r) => r.method === 'DELETE')).toBe(true);
});

test('Busiest today asks for the usage order from the first page', async () => {
  const net = fakeApi({ '/api/admin/api-tokens': () => Response.json({ total: 0, items: [] }) });
  renderWithProviders(<TokensPanel />);
  expect(await screen.findByText('Nobody has made a token yet.')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Busiest today' }));
  expect(await screen.findByText('No token has been used today.')).toBeTruthy();
  expect(net.requests.some((r) => r.url.includes('sort=usage') && r.url.includes('offset=0'))).toBe(true);
});

test('pages through a long list', async () => {
  const net = fakeApi({ '/api/admin/api-tokens': () => Response.json({ total: 25, items: [k()] }) });
  renderWithProviders(<TokensPanel />);
  expect(await screen.findByText('1 to 10 of 25')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('11 to 20 of 25')).toBeTruthy();
  expect(net.requests.some((r) => r.url.includes('offset=10'))).toBe(true);
});
