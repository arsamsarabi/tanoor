import { afterEach, expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders } from '@/testing';
import { Passkeys } from './Passkeys';

const key = {
  id: 'pk1',
  name: 'Laptop',
  createdAt: '2026-12-01T10:00:00.000Z',
  deviceType: 'multiDevice',
  backedUp: true,
};
const win = window as unknown as { PublicKeyCredential?: unknown };
afterEach(() => {
  win.PublicKeyCredential = undefined;
});

test('nothing is shown when the operator turned passkeys off', async () => {
  const net = fakeApi({ '/api/instance': () => Response.json(instanceBody({ passkeys: false })) });
  renderWithProviders(<Passkeys />);
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByRole('heading', { name: 'Passkeys' })).toBeNull();
  expect(net.requests.some((r) => r.url.includes('/passkey/'))).toBe(false);
});

test('lists passkeys by name, with an add form where the browser supports them', async () => {
  win.PublicKeyCredential = class {};
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ passkeys: true })),
    '/api/auth/passkey/list-user-passkeys': () => Response.json([key]),
  });
  renderWithProviders(<Passkeys />);
  expect(await screen.findByText('Laptop')).toBeTruthy();
  expect(screen.getByLabelText('Name of the passkey')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add a passkey' })).toBeTruthy();
});

test('says so when the browser has no passkeys, and offers no add button', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ passkeys: true })),
    '/api/auth/passkey/list-user-passkeys': () => Response.json([]),
  });
  renderWithProviders(<Passkeys />);
  expect(await screen.findByText('You have no passkeys yet.')).toBeTruthy();
  expect(screen.getByText("This browser can't make passkeys.")).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add a passkey' })).toBeNull();
});

test('removing one asks first, then sends its id', async () => {
  win.PublicKeyCredential = class {};
  const net = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ passkeys: true })),
    '/api/auth/passkey/list-user-passkeys': () => Response.json([key]),
    '/api/auth/passkey/delete-passkey': () => Response.json({ status: true }),
  });
  renderWithProviders(<Passkeys />);
  await userEvent.click(await screen.findByRole('button', { name: 'Remove Laptop' }));
  const dialog = await screen.findByRole('alertdialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
  await screen.findByText('You have no passkeys yet.').catch(() => undefined);
  const sent = net.requests.find((r) => r.url.endsWith('/passkey/delete-passkey'));
  expect(await sent?.json()).toEqual({ id: 'pk1' });
  // The row's button goes with the passkey: focus moves to the name field instead of the page.
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name of the passkey')));
});

test('removing the last way to sign in shows the server reason', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ passkeys: true })),
    '/api/auth/passkey/list-user-passkeys': () => Response.json([key]),
    '/api/auth/passkey/delete-passkey': () => jsonError(400, "That's your only way to sign in.", 'LAST_SIGN_IN_METHOD'),
  });
  renderWithProviders(<Passkeys />);
  await userEvent.click(await screen.findByRole('button', { name: 'Remove Laptop' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }));
  expect((await screen.findByRole('alert')).textContent).toContain('only way to sign in');
});
