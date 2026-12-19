import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, renderWithProviders, signedOut } from '@/testing';
import { SignInPage } from './SignInPage';
import { SignUpPage } from './SignUpPage';

const base = (over: Record<string, unknown> = {}): Record<string, () => Response> => ({
  '/api/instance': () => Response.json(instanceBody(over)),
  '/api/auth/get-session': signedOut,
});

test('no provider buttons when none is set up', async () => {
  fakeApi(base());
  renderWithProviders(<SignInPage />);
  await screen.findByRole('button', { name: 'Sign in' });
  expect(screen.queryByRole('button', { name: /Continue with/ })).toBeNull();
});

test('only the enabled providers get a button, on sign-in and on sign-up', async () => {
  fakeApi(base({ socialProviders: ['github'] }));
  const first = renderWithProviders(<SignInPage />);
  expect(await screen.findByRole('button', { name: 'Continue with GitHub' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
  first.unmount();
  renderWithProviders(<SignUpPage />);
  expect(await screen.findByRole('button', { name: 'Continue with GitHub' })).toBeTruthy();
});

test('a provider button starts the redirect and carries the invite through it', async () => {
  const net = fakeApi({
    ...base({ socialProviders: ['google'], registration: 'invite_only' }),
    '/api/auth/sign-in/social': () => Response.json({ url: 'https://accounts.google.com/x', redirect: false }),
  });
  renderWithProviders(<SignUpPage invite="inv-token" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
  const sent = net.requests.find((r) => r.url.endsWith('/sign-in/social'));
  expect(await sent?.json()).toMatchObject({
    provider: 'google',
    callbackURL: '/',
    errorCallbackURL: '/sign-in',
    additionalData: { invite: 'inv-token' },
  });
});

test('a provider sign-in that came back with an error says why, from a fixed message', async () => {
  fakeApi(base({ socialProviders: ['google'] }));
  renderWithProviders(<SignInPage error="OAUTH_EMAIL_UNVERIFIED" />);
  expect((await screen.findByRole('alert')).textContent).toContain("hasn't confirmed your email");
});

test('an unknown error code gets the generic line, never the code itself', async () => {
  fakeApi(base({ socialProviders: ['google'] }));
  renderWithProviders(<SignInPage error="<b>evil</b>" />);
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain("didn't work");
  expect(alert.textContent).not.toContain('evil');
});
