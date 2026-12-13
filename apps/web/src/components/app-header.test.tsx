import { afterEach, expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { AppHeader } from './app-header';

const sessionOf = (role: string) => (): Response =>
  Response.json({ user: { id: '1', name: 'Ada Lovelace', role }, session: {} });
const base = (session: () => Response): Record<string, () => Response> => ({
  '/api/instance': () => Response.json(instanceBody()),
  '/api/auth/get-session': session,
});
const openMenu = async (): Promise<void> => {
  await userEvent.click(await screen.findByRole('button', { name: 'Your account' }));
};

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-palette');
});

test('a visitor gets a Sign in link and no account menu', async () => {
  fakeApi(base(signedOut));
  renderWithProviders(<AppHeader />, { route: '/recipes/x' });
  expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toBe('/sign-in');
  expect(screen.queryByRole('button', { name: 'Your account' })).toBeNull();
});

test.each(['/sign-in', '/sign-up'])(
  '%s leads with sign-in itself, so the header adds no second Sign in',
  async (route) => {
    fakeApi(base(signedOut));
    renderWithProviders(<AppHeader />, { route });
    await screen.findByRole('link', { name: /Tanoor/ });
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  },
);

test('a visitor on Explore still gets a Sign in link', async () => {
  fakeApi(base(signedOut));
  renderWithProviders(<AppHeader />, { route: '/' });
  expect((await screen.findByRole('link', { name: 'Sign in' })).getAttribute('href')).toBe('/sign-in');
});

test('the menu shows the initials, Preferences, and Admin only to admins', async () => {
  fakeApi(base(sessionOf('user')));
  const { unmount } = renderWithProviders(<AppHeader />);
  expect((await screen.findByRole('button', { name: 'Your account' })).textContent).toBe('AL');
  await openMenu();
  expect((await screen.findByRole('menuitem', { name: 'Preferences' })).getAttribute('href')).toBe(
    '/settings/preferences',
  );
  expect(screen.queryByRole('menuitem', { name: 'Admin' })).toBeNull();
  unmount();

  fakeApi(base(sessionOf('admin')));
  renderWithProviders(<AppHeader />);
  await openMenu();
  expect((await screen.findByRole('menuitem', { name: 'Admin' })).getAttribute('href')).toBe('/admin/instance');
});

test('the menu holds only Preferences, Households, Admin and Sign out', async () => {
  fakeApi(base(sessionOf('admin')));
  renderWithProviders(<AppHeader />);
  await openMenu();
  const items = await screen.findAllByRole('menuitem');
  expect(items.map((i) => i.textContent)).toEqual(['Preferences', 'Households', 'Admin', 'Sign out']);
});

test('the account menu has no light or dark switch; the palette is under Preferences', async () => {
  fakeApi(base(sessionOf('user')));
  renderWithProviders(<AppHeader />);
  await openMenu();
  await screen.findByRole('menuitem', { name: 'Preferences' });
  expect(screen.queryByRole('menuitemradio')).toBeNull();
});

test('signing out clears the cached session and goes home', async () => {
  fakeApi({ ...base(sessionOf('admin')), '/api/auth/sign-out': () => Response.json({ success: true }) });
  const { router, queryClient } = renderWithProviders(<AppHeader />, { route: '/somewhere' });
  await screen.findByRole('button', { name: 'Your account' });
  queryClient.setQueryData(['admin', 'invites'], [{ id: 'secret' }]);
  queryClient.setQueryData(['admin', 'instance'], { name: 'Private' });
  await openMenu();
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  expect(queryClient.getQueryData(['session'])).toBeNull();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Your account' })).toBeNull());
  // user-scoped data doesn't outlive the session
  expect(queryClient.getQueryData(['admin', 'invites'])).toBeUndefined();
  expect(queryClient.getQueryData(['admin', 'instance'])).toBeUndefined();
});

test('a failed sign-out shows an error and Sign out stays available', async () => {
  fakeApi({ ...base(sessionOf('user')), '/api/auth/sign-out': () => jsonError(500, 'boom') });
  renderWithProviders(<AppHeader />);
  await openMenu();
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't sign you out");
  await openMenu();
  expect((await screen.findByRole('menuitem', { name: 'Sign out' })).getAttribute('aria-disabled')).toBeNull();
});
