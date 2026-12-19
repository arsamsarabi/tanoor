import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

test('sign-up stays pending until the session has been fetched', async () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  fakeApi({
    ...base(),
    '/api/auth/get-session': async () => {
      if (signedUp) await gate;
      return signedUp ? Response.json({ user: { id: '1', name: 'Bob' }, session: {} }) : signedOut();
    },
    '/api/auth/sign-up/email': () => {
      signedUp = true;
      return Response.json({ token: 't', user: { id: '1' } });
    },
  });
  let signedUp = false;
  const { router } = renderWithProviders(<SignUpPage />, { route: '/sign-up' });
  await userEvent.type(await screen.findByLabelText('Your name'), 'Bob');
  await userEvent.type(screen.getByLabelText('Email'), 'bob@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  const pending = await screen.findByRole('button', { name: 'Creating account…' });
  await new Promise((r) => setTimeout(r, 50));
  expect((pending as HTMLButtonElement).disabled).toBe(true);
  expect(router.state.location.pathname).toBe('/sign-up');
  release();
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
});

test('sign-in and sign-up show a loading line, then an error with Try again when the instance fails', async () => {
  for (const Page of [SignInPage, SignUpPage]) {
    let fail = true;
    fakeApi({
      '/api/instance': () => (fail ? Response.json({}, { status: 500 }) : Response.json(instanceBody())),
      '/api/auth/get-session': signedOut,
    });
    const { unmount } = renderWithProviders(<Page />);
    expect(await screen.findByRole('status')).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toContain("Couldn't reach this Tanoor");
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Email')).toBeTruthy();
    unmount();
  }
});

test('inputs are marked invalid after a failed submit', async () => {
  fakeApi({ ...base(), '/api/auth/sign-in/email': () => jsonError(401, 'Invalid email or password') });
  renderWithProviders(<SignInPage />);
  const email = await screen.findByLabelText('Email');
  expect(email.getAttribute('aria-invalid')).toBeNull();
  await userEvent.type(email, 'ada@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'wrong password!');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByRole('alert');
  expect(email.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Password').getAttribute('aria-invalid')).toBe('true');
});

test('the passkey button shows only when passkeys are on and the browser has them', async () => {
  const win = window as unknown as { PublicKeyCredential?: unknown };
  try {
    win.PublicKeyCredential = class {};
    fakeApi(base({ passkeys: true }));
    const first = renderWithProviders(<SignInPage />);
    expect(await screen.findByRole('button', { name: 'Sign in with a passkey' })).toBeTruthy();
    first.unmount();

    fakeApi(base({ passkeys: false }));
    const second = renderWithProviders(<SignInPage />);
    await screen.findByRole('button', { name: 'Sign in' });
    expect(screen.queryByRole('button', { name: 'Sign in with a passkey' })).toBeNull();
    second.unmount();

    win.PublicKeyCredential = undefined;
    fakeApi(base({ passkeys: true }));
    renderWithProviders(<SignInPage />);
    await screen.findByRole('button', { name: 'Sign in' });
    expect(screen.queryByRole('button', { name: 'Sign in with a passkey' })).toBeNull();
  } finally {
    win.PublicKeyCredential = undefined;
  }
});
