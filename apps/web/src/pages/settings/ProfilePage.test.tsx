import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders, signedOut } from '@/testing';
import { ProfilePage } from './ProfilePage';

test('name and bio save together, and Save waits for a change', async () => {
  let saved = { name: 'Ada', bio: '', image: null };
  const net = fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/me/profile': async (req) => {
      if (req.method === 'PATCH') saved = { ...saved, ...((await req.json()) as object) };
      return Response.json(saved);
    },
  });
  renderWithProviders(<ProfilePage />);
  const save = await screen.findByRole('button', { name: 'Save profile' });
  expect(save.hasAttribute('disabled')).toBe(true);
  await userEvent.type(screen.getByLabelText('About you'), 'Stews and flatbread.');
  await userEvent.click(save);
  await waitFor(() => expect(saved.bio).toBe('Stews and flatbread.'));
  expect(await screen.findByText('Profile saved.')).toBeDefined();
  expect(net.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
});

test('a too-short new password is refused before anything is sent', async () => {
  const net = fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/me/profile': () => Response.json({ name: 'Ada', bio: '', image: null }),
  });
  renderWithProviders(<ProfilePage />);
  await userEvent.type(await screen.findByLabelText('Current password'), 'old-password-1');
  await userEvent.type(screen.getByLabelText('New password'), 'short');
  await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
  expect(screen.getByText('Use at least 10 characters.')).toBeDefined();
  expect(net.requests.some((r) => r.url.includes('change-password'))).toBe(false);
});

test('deleting the account asks for the password and sends it', async () => {
  const net = fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/auth/delete-user': () => Response.json({ success: true }),
    '/api/me/profile': () => Response.json({ name: 'Ada', bio: '', image: null }),
  });
  renderWithProviders(<ProfilePage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete my account…' }));
  const confirm = screen.getByRole('button', { name: 'Delete everything' });
  expect(confirm.hasAttribute('disabled')).toBe(true);
  await userEvent.type(screen.getByLabelText('Your password'), 'correct horse battery');
  await userEvent.click(confirm);
  await waitFor(() => expect(net.requests.some((r) => r.url.includes('delete-user'))).toBe(true));
});

test('an account without a password has no password card, and deleting needs no password', async () => {
  const net = fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/auth/list-accounts': () => Response.json([{ id: 'a1', providerId: 'google' }]),
    '/api/auth/delete-user': () => Response.json({ success: true }),
    '/api/me/profile': () => Response.json({ name: 'Ada', bio: '', image: null }),
  });
  renderWithProviders(<ProfilePage />);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete my account…' }));
  expect(screen.queryByLabelText('Your password')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Change password' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Delete everything' }));
  await waitFor(() => expect(net.requests.some((r) => r.url.includes('delete-user'))).toBe(true));
  const sent = net.requests.find((r) => r.url.includes('delete-user'));
  expect(await sent?.json()).toEqual({});
});

test('the public page saves an address and turns on together', async () => {
  let saved = { name: 'Ada', bio: '', image: null, handle: null as string | null, profilePublic: false };
  const net = fakeApi({
    '/api/auth/get-session': signedOut,
    '/api/me/profile': async (req) => {
      if (req.method === 'PATCH') saved = { ...saved, ...((await req.json()) as object) };
      return Response.json(saved);
    },
  });
  renderWithProviders(<ProfilePage />);
  const toggle = await screen.findByRole('switch', { name: 'Show my public page' });
  expect(toggle.hasAttribute('disabled')).toBe(true);
  await userEvent.type(screen.getByLabelText('Address'), ' Ada-Cooks ');
  await userEvent.click(screen.getByRole('switch', { name: 'Show my public page' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save public page' }));
  await waitFor(() => expect(saved.profilePublic).toBe(true));
  expect(saved.handle).toBe('ada-cooks');
  expect(net.requests.filter((r) => r.method === 'PATCH')).toHaveLength(1);
});
