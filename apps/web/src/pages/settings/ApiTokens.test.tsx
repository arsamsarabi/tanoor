import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { ApiTokens, expiryChoices } from './ApiTokens';

const token = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Laptop',
  prefix: 'tnr_abcd',
  scopes: ['recipes:read'],
  dateCreated: '2026-12-01T10:00:00.000Z',
  lastUsedAt: null,
  expiresAt: '2099-12-01T10:00:00.000Z',
  revokedAt: null,
};
const list = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  enabled: true,
  grantableScopes: ['recipes:read'],
  maxDays: 365,
  maxLive: 20,
  tokens: [token],
  ...over,
});

test('lists tokens by name and prefix, never a secret', async () => {
  fakeApi({ '/api/api-tokens': () => Response.json(list()) });
  renderWithProviders(<ApiTokens />);
  expect(await screen.findByText('Laptop')).toBeTruthy();
  expect(screen.getByText('tnr_abcd…')).toBeTruthy();
  expect(screen.getByText(/Not used yet/)).toBeTruthy();
});

test('making a token sends the name, scope and an expiry, and shows the secret once with a copy button', async () => {
  const net = fakeApi({
    '/api/api-tokens': (req) =>
      req.method === 'POST'
        ? Response.json({ token, secret: `tnr_${'s'.repeat(43)}` }, { status: 201 })
        : Response.json(list({ tokens: [] })),
  });
  renderWithProviders(<ApiTokens />);
  expect(await screen.findByText('You have no tokens yet.')).toBeTruthy();
  expect(screen.queryByLabelText('New API token')).toBeNull();
  const scopes = screen.getByRole('group', { name: 'What it may do' });
  expect((within(scopes).getByRole('checkbox') as HTMLInputElement).getAttribute('aria-checked')).toBe('true');
  await userEvent.type(screen.getByLabelText('Name of the token'), 'CI');
  await userEvent.click(screen.getByRole('button', { name: 'Create token' }));
  expect(((await screen.findByLabelText('New API token')) as HTMLInputElement).value).toBe(`tnr_${'s'.repeat(43)}`);
  expect(screen.getByText(/It is not shown again/)).toBeTruthy();
  expect(screen.getByRole('button', { name: /Copy token/ })).toBeTruthy();
  const body = (await net.requests.find((r) => r.method === 'POST')?.json()) as {
    name: string;
    scopes: string[];
    expiresAt: string;
  };
  expect(body.name).toBe('CI');
  expect(body.scopes).toEqual(['recipes:read']);
  const days = (new Date(body.expiresAt).getTime() - Date.now()) / 86_400_000;
  expect(Math.round(days)).toBe(365);
});

test('revoking asks first, then revokes', async () => {
  const net = fakeApi({
    '/api/api-tokens': () => Response.json(list()),
    [`/api/api-tokens/${token.id}`]: () => new Response(null, { status: 204 }),
  });
  renderWithProviders(<ApiTokens />);
  await userEvent.click(await screen.findByRole('button', { name: 'Revoke Laptop' }));
  expect(net.requests.some((r) => r.method === 'DELETE')).toBe(false);
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Revoke' }));
  expect(net.requests.some((r) => r.method === 'DELETE' && r.url.endsWith(`/api-tokens/${token.id}`))).toBe(true);
  // The Revoke button goes with the token: focus moves to its row instead of the page.
  await waitFor(() => expect(document.activeElement?.tagName).toBe('LI'));
});

test('a revoked token stays listed with its date and no revoke button', async () => {
  fakeApi({
    '/api/api-tokens': () => Response.json(list({ tokens: [{ ...token, revokedAt: '2026-12-02T10:00:00.000Z' }] })),
  });
  renderWithProviders(<ApiTokens />);
  expect(await screen.findByText(/Revoked/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Revoke Laptop' })).toBeNull();
});

test('when the operator turned tokens off there is no form', async () => {
  fakeApi({ '/api/api-tokens': () => Response.json(list({ enabled: false })) });
  renderWithProviders(<ApiTokens />);
  expect(await screen.findByText(/turned API tokens off/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Create token' })).toBeNull();
});

test('at the cap the form says why and cannot be sent', async () => {
  fakeApi({ '/api/api-tokens': () => Response.json(list({ maxLive: 1 })) });
  renderWithProviders(<ApiTokens />);
  expect(await screen.findByText('You hold 1 live token. Revoke one to make another.')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Create token' }) as HTMLButtonElement).disabled).toBe(true);
});

test('a refusal from the server is shown', async () => {
  fakeApi({
    '/api/api-tokens': (req) =>
      req.method === 'POST'
        ? Response.json({ error: 'You already have 20 live tokens. Revoke one first.' }, { status: 409 })
        : Response.json(list({ tokens: [] })),
  });
  renderWithProviders(<ApiTokens />);
  await userEvent.type(await screen.findByLabelText('Name of the token'), 'CI');
  await userEvent.click(screen.getByRole('button', { name: 'Create token' }));
  expect(await screen.findByText('You already have 20 live tokens. Revoke one first.')).toBeTruthy();
});

test('the lifetimes on offer stop at what the operator allows', () => {
  expect(expiryChoices(365)).toEqual([30, 90, 365]);
  expect(expiryChoices(90)).toEqual([30, 90]);
  expect(expiryChoices(7)).toEqual([7]);
});

const ALL = [
  'recipes:read',
  'recipes:write',
  'library:read',
  'library:write',
  'planner:read',
  'planner:write',
  'profile:read',
];

test('all seven scopes are listed in Read and Write groups with a plain line each; only recipes:read starts ticked, and writes carry a warning', async () => {
  const net = fakeApi({
    '/api/api-tokens': (req) =>
      req.method === 'POST'
        ? Response.json({ token, secret: `tnr_${'s'.repeat(43)}` }, { status: 201 })
        : Response.json(list({ grantableScopes: ALL, tokens: [] })),
  });
  renderWithProviders(<ApiTokens />);
  const scopes = await screen.findByRole('group', { name: 'What it may do' });
  expect(within(scopes).getAllByRole('checkbox')).toHaveLength(7);
  expect(within(scopes).getByText('Read')).toBeTruthy();
  expect(within(scopes).getByText('Write')).toBeTruthy();
  expect(within(scopes).getByText(/Write scopes let the token change your data/)).toBeTruthy();
  expect(within(scopes).getByText(/Change your meal plan and shopping lists/)).toBeTruthy();
  const ticked = within(scopes)
    .getAllByRole('checkbox')
    .filter((c) => c.getAttribute('aria-checked') === 'true');
  expect(ticked).toHaveLength(1);
  await userEvent.click(within(scopes).getByRole('checkbox', { name: /library:write/ }));
  await userEvent.type(screen.getByLabelText('Name of the token'), 'Bot');
  await userEvent.click(screen.getByRole('button', { name: 'Create token' }));
  await screen.findByLabelText('New API token');
  const body = (await net.requests.find((r) => r.method === 'POST')?.json()) as { scopes: string[] };
  expect(body.scopes).toEqual(['recipes:read', 'library:write']);
});
