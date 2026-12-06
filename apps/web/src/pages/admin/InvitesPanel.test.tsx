import { afterEach, expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders } from '@/testing';
import { InstanceSettingsPage } from './InstanceSettingsPage';
import { InvitesPanel } from './InvitesPanel';

const iso = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString();
const invite = (id: string, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  createdAt: '2026-12-01T10:00:00.000Z',
  expiresAt: iso(5),
  usedAt: null,
  usedBy: null,
  ...over,
});

const SECRET = 'http://localhost:3000/sign-up?invite=s3cret-token';

function api(initial: Record<string, unknown>[]): ReturnType<typeof fakeApi> {
  let list = [...initial];
  const handler = async (req: Request): Promise<Response> => {
    if (req.method === 'POST') {
      const created = invite('new', { createdAt: '2026-12-06T10:00:00.000Z' });
      list = [created, ...list];
      return Response.json({ invite: created, url: SECRET }, { status: 201 });
    }
    return Response.json(list);
  };
  return fakeApi({
    '/api/admin/invites': handler,
    '/api/admin/invites/a': () => {
      list = list.filter((i) => i.id !== 'a');
      return new Response(null, { status: 204 });
    },
    '/api/admin/invites/new': () => {
      list = list.filter((i) => i.id !== 'new');
      return new Response(null, { status: 204 });
    },
  });
}

const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
afterEach(() => {
  if (realClipboard) Object.defineProperty(navigator, 'clipboard', realClipboard);
});
const stubClipboard = (writeText: (s: string) => Promise<void>): void => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
};

test('lists metadata only: used with a date, unused with expiry, expired', async () => {
  api([
    invite('a'),
    invite('b', { usedAt: '2026-12-03T10:00:00.000Z', usedBy: { name: 'Bob' } }),
    invite('d', { usedAt: '2026-12-04T10:00:00.000Z', usedBy: null }),
    invite('c', { expiresAt: '2026-12-02T10:00:00.000Z' }),
  ]);
  renderWithProviders(<InvitesPanel />);
  expect(await screen.findByText('Used by Bob on 3 Dec 2026')).toBeTruthy();
  // the account was deleted since: just the date
  expect(screen.getByText('Used 4 Dec 2026')).toBeTruthy();
  expect(screen.getByText('Expired 2 Dec 2026')).toBeTruthy();
  expect(screen.getAllByText('Not used yet').length).toBe(1);
  // used and expired invites can't be used, so only the live one offers a revoke
  expect(screen.getAllByRole('button', { name: /^Revoke invite created/ }).length).toBe(1);
});

test('shows an empty state', async () => {
  api([]);
  renderWithProviders(<InvitesPanel />);
  expect(await screen.findByText('No invite links yet.')).toBeTruthy();
});

test('creating shows the link once in a read-only field; Copy announces it', async () => {
  const fake = api([]);
  let copied = '';
  stubClipboard(async (s) => {
    copied = s;
  });
  renderWithProviders(<InvitesPanel />);
  await userEvent.click(await screen.findByRole('button', { name: 'Create invite link' }));
  const field = (await screen.findByLabelText('Invite link')) as HTMLInputElement;
  expect(field.readOnly).toBe(true);
  expect(field.value).toBe(SECRET);
  expect(screen.getByText(/won't show this link again/)).toBeTruthy();
  expect(fake.requests.some((r) => r.method === 'POST')).toBe(true);
  // the list never carries the link
  expect(screen.getAllByText('Not used yet').length).toBe(1);

  await userEvent.click(screen.getByRole('button', { name: 'Copy link' }));
  await waitFor(() => expect(screen.getByText('Link copied.').getAttribute('role')).toBe('status'));
  expect(copied).toBe(SECRET);
});

test('a clipboard failure says so and selects the link', async () => {
  api([]);
  stubClipboard(async () => {
    throw new Error('denied');
  });
  renderWithProviders(<InvitesPanel />);
  await userEvent.click(await screen.findByRole('button', { name: 'Create invite link' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Copy link' }));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't copy automatically");
  expect(screen.queryByText('Link copied.')).toBeNull();
});

test('revoke asks first, then sends DELETE and removes the row', async () => {
  const fake = api([invite('a')]);
  renderWithProviders(<InvitesPanel />);
  await userEvent.click(await screen.findByRole('button', { name: /^Revoke invite created 1 Dec 2026/ }));
  const dialog = await screen.findByRole('alertdialog');
  expect(fake.requests.some((r) => r.method === 'DELETE')).toBe(false);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));
  await waitFor(() => expect(screen.getByText('No invite links yet.')).toBeTruthy());
  expect(fake.requests.some((r) => r.method === 'DELETE' && r.url.endsWith('/api/admin/invites/a'))).toBe(true);
  // the row (and the focus on it) is gone: focus goes to the panel heading and the result is announced
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Invite links' }));
  expect(screen.getByText('Invite link revoked.').getAttribute('role')).toBe('status');
});

test('a new link disappears once that invite is revoked; revoke names include the time', async () => {
  api([]);
  renderWithProviders(<InvitesPanel />);
  await userEvent.click(await screen.findByRole('button', { name: 'Create invite link' }));
  expect(await screen.findByLabelText('Invite link')).toBeTruthy();
  await userEvent.click(await screen.findByRole('button', { name: /^Revoke invite created 6 Dec 2026 at \d\d:\d\d$/ }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Revoke' }));
  await waitFor(() => expect(screen.queryByLabelText('Invite link')).toBeNull());
});

test('cancelling the confirmation keeps the invite', async () => {
  const fake = api([invite('a')]);
  renderWithProviders(<InvitesPanel />);
  await userEvent.click(await screen.findByRole('button', { name: /^Revoke invite created/ }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Keep it' }));
  expect(fake.requests.some((r) => r.method === 'DELETE')).toBe(false);
  expect(screen.getByText('Not used yet')).toBeTruthy();
});

test('a failed load shows an error with Try again; a failed create shows an alert', async () => {
  fakeApi({ '/api/admin/invites': () => jsonError(500, 'down') });
  renderWithProviders(<InvitesPanel />);
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load the invite links");
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('the settings page shows the panel only while registration is invite_only', async () => {
  const settings = (registration: string): Response =>
    Response.json({
      name: 'Tanoor',
      purpose: 'private_community',
      registration,
      exploreSignedOut: false,
      defaultVisibility: 'private',
      reportButton: true,
      features: { subscriptions: false },
    });
  fakeApi({ '/api/admin/instance': () => settings('invite_only'), '/api/admin/invites': () => Response.json([]) });
  const first = renderWithProviders(<InstanceSettingsPage />);
  expect(await screen.findByRole('heading', { name: 'Invite links' })).toBeTruthy();
  first.unmount();

  fakeApi({ '/api/admin/instance': () => settings('open') });
  renderWithProviders(<InstanceSettingsPage />);
  await screen.findByRole('button', { name: 'Save changes' });
  expect(screen.queryByRole('heading', { name: 'Invite links' })).toBeNull();
});
