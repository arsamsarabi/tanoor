import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders } from '@/testing';
import { SignInMethods } from './SignInMethods';

const credential = { id: 'a1', providerId: 'credential' };
const google = { id: 'a2', providerId: 'google' };

test('shows nothing when no provider is set up and none is linked', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody()),
    '/api/auth/list-accounts': () => Response.json([credential]),
  });
  renderWithProviders(<SignInMethods />);
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByRole('heading', { name: 'Sign-in providers' })).toBeNull();
});

test('lists linked providers and offers the others to link', async () => {
  const net = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ socialProviders: ['google', 'github'] })),
    '/api/auth/list-accounts': () => Response.json([credential, google]),
    '/api/auth/link-social': () => Response.json({ url: 'https://github.com/login/oauth/authorize', redirect: false }),
  });
  renderWithProviders(<SignInMethods />);
  expect(await screen.findByRole('button', { name: 'Unlink Google' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Link Google' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Link GitHub' }));
  const sent = net.requests.find((r) => r.url.endsWith('/link-social'));
  expect(await sent?.json()).toMatchObject({ provider: 'github', callbackURL: '/settings/profile' });
});

test('unlinking asks first and sends the account id', async () => {
  const net = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ socialProviders: ['google'] })),
    '/api/auth/list-accounts': () => Response.json([credential, google]),
    '/api/auth/unlink-account': () => Response.json({ status: true }),
  });
  renderWithProviders(<SignInMethods />);
  await userEvent.click(await screen.findByRole('button', { name: 'Unlink Google' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Unlink' }));
  await screen.findByRole('button', { name: 'Link Google' }).catch(() => undefined);
  const sent = net.requests.find((r) => r.url.endsWith('/unlink-account'));
  expect(await sent?.json()).toEqual({ accountId: 'a2' });
});

test('unlinking the last way to sign in shows the server reason', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ socialProviders: ['google'] })),
    '/api/auth/list-accounts': () => Response.json([google]),
    '/api/auth/unlink-account': () => jsonError(400, "That's your only way to sign in.", 'LAST_SIGN_IN_METHOD'),
  });
  renderWithProviders(<SignInMethods />);
  await userEvent.click(await screen.findByRole('button', { name: 'Unlink Google' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Unlink' }));
  expect((await screen.findByRole('alert')).textContent).toContain('only way to sign in');
});
