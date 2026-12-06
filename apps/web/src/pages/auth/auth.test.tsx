import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppHeader } from '@/components';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { SignInPage } from './SignInPage';
import { SignUpPage } from './SignUpPage';

const base = (over: Record<string, unknown> = {}): Record<string, () => Response> => ({
  '/api/instance': () => Response.json(instanceBody(over)),
  '/api/auth/get-session': signedOut,
});

test('sign-in fields are labelled and a wrong password shows the server message as an alert', async () => {
  fakeApi({ ...base(), '/api/auth/sign-in/email': () => jsonError(401, 'Invalid email or password') });
  renderWithProviders(<SignInPage />);
  await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'wrong password!');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Invalid email or password');
  expect(document.activeElement).toBe(alert);
});

test('an unconfirmed email says so', async () => {
  fakeApi({ ...base(), '/api/auth/sign-in/email': () => jsonError(403, 'Email not verified') });
  renderWithProviders(<SignInPage />);
  await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Confirm your email first');
});

test('signing in refreshes the session and goes home', async () => {
  let signedIn = false;
  fakeApi({
    ...base(),
    '/api/auth/get-session': () =>
      signedIn ? Response.json({ user: { id: '1', name: 'Ada' }, session: {} }) : signedOut(),
    '/api/auth/sign-in/email': () => {
      signedIn = true;
      return Response.json({ token: 't', user: { id: '1' } });
    },
  });
  const { router, queryClient } = renderWithProviders(<SignInPage />, { route: '/sign-in' });
  await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  expect(queryClient.getQueryData(['session'])).toMatchObject({ user: { name: 'Ada' } });
});

test('"Forgot password?" is only offered when email is set up', async () => {
  fakeApi(base({ passwordReset: false }));
  renderWithProviders(<SignInPage />);
  await screen.findByRole('button', { name: 'Sign in' });
  expect(screen.queryByRole('link', { name: 'Forgot password?' })).toBeNull();
});

test('"Forgot password?" links to the reset page when email is set up', async () => {
  fakeApi(base());
  renderWithProviders(<SignInPage />);
  expect((await screen.findByRole('link', { name: 'Forgot password?' })).getAttribute('href')).toBe('/forgot-password');
});

test('sign-up on an invite-only instance without an invite explains why', async () => {
  fakeApi(base({ registration: 'invite_only' }));
  renderWithProviders(<SignUpPage />);
  expect(await screen.findByText('This Tanoor is invite-only. Open the invite link you were sent.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
});

test('sign-up closes when only one person may use the instance', async () => {
  fakeApi(base({ registration: 'single_user' }));
  renderWithProviders(<SignUpPage />);
  expect(await screen.findByText('Sign-ups are closed on this Tanoor.')).toBeTruthy();
});

test('sign-up with confirmation on says to check email, and sends the invite header', async () => {
  const api = fakeApi({
    ...base({ registration: 'invite_only', emailVerification: true }),
    '/api/auth/sign-up/email': () => Response.json({ token: null, user: { id: '1', email: 'bob@example.com' } }),
  });
  renderWithProviders(<SignUpPage invite="abc" />);
  await userEvent.type(await screen.findByLabelText('Your name'), 'Bob');
  await userEvent.type(screen.getByLabelText('Email'), 'bob@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Check your email'));
  const sent = api.requests.find((r) => r.url.endsWith('/sign-up/email'));
  expect(sent?.headers.get('x-tanoor-invite')).toBe('abc');
});

test('the password field is described by its hint', async () => {
  fakeApi(base());
  renderWithProviders(<SignUpPage />);
  const password = await screen.findByLabelText('Password');
  expect(document.getElementById(password.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
    'At least 10 characters.',
  );
});

test('signing out clears the cached session and goes home', async () => {
  const session = { user: { id: '1', name: 'Ada', role: 'admin' }, session: {} };
  fakeApi({
    ...base(),
    '/api/auth/get-session': () => Response.json(session),
    '/api/auth/sign-out': () => Response.json({ success: true }),
  });
  const { router, queryClient } = renderWithProviders(<AppHeader />, { route: '/somewhere' });
  await screen.findByText('Ada');
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  expect(queryClient.getQueryData(['session'])).toBeNull();
});
