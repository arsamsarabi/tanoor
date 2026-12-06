import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { SetupPage } from './SetupPage';

const admin = { user: { id: '1', name: 'Ada', role: 'admin', emailVerified: true }, session: {} };

async function fillAccount(): Promise<void> {
  await userEvent.type(await screen.findByLabelText('Your name'), 'Ada');
  await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'correct horse battery');
  await userEvent.type(screen.getByLabelText('Setup code'), '1234');
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

test('step 1 sends the setup code with the admin sign-up, then signs in and shows the purpose step', async () => {
  let signedIn = false;
  const api = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ needsSetup: true, onboarded: false })),
    '/api/auth/get-session': () => (signedIn ? Response.json(admin) : signedOut()),
    '/api/auth/sign-up/email': () => Response.json({ token: null, user: { id: '1' } }),
    '/api/auth/sign-in/email': () => {
      signedIn = true;
      return Response.json({ token: 't', user: { id: '1' } });
    },
  });
  renderWithProviders(<SetupPage />);
  await fillAccount();
  expect(await screen.findByRole('radio', { name: 'Family and friends' })).toBeTruthy();
  const signUp = api.requests.find((r) => r.url.endsWith('/sign-up/email'));
  expect(signUp?.headers.get('x-tanoor-setup-code')).toBe('1234');
  const urls = api.requests.map((r) => new URL(r.url).pathname);
  expect(urls.indexOf('/api/auth/sign-in/email')).toBeGreaterThan(urls.indexOf('/api/auth/sign-up/email'));
});

test('a wrong code shows the server message and keeps the code', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ needsSetup: true, onboarded: false })),
    '/api/auth/get-session': signedOut,
    '/api/auth/sign-up/email': () => jsonError(400, "That setup code isn't right. Check the server log."),
  });
  renderWithProviders(<SetupPage />);
  await fillAccount();
  expect((await screen.findByRole('alert')).textContent).toContain("That setup code isn't right");
  expect((screen.getByLabelText('Setup code') as HTMLInputElement).value).toBe('1234');
  expect(screen.getByLabelText('Setup code').getAttribute('aria-invalid')).toBe('true');
});

test('a signed-in admin resumes at step 2 and posts name and purpose to onboard', async () => {
  const api = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ onboarded: false })),
    '/api/auth/get-session': () => Response.json(admin),
    '/api/admin/instance/onboard': () => Response.json({}),
  });
  const { router } = renderWithProviders(<SetupPage />, { route: '/setup' });
  const finish = await screen.findByRole('button', { name: 'Finish setup' });
  expect((finish as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole('listitem', { current: 'step' }).textContent).toContain("What's this Tanoor for?");
  await userEvent.click(screen.getByRole('radio', { name: 'Family and friends' }));
  expect(screen.getByRole('radio', { name: 'Family and friends' }).parentElement?.className).toContain('border-ring');
  expect(screen.getByRole('radiogroup', { name: "What's this Tanoor for?" })).toBeTruthy();
  const name = screen.getByLabelText('Name this Tanoor');
  await userEvent.clear(name);
  await userEvent.type(name, 'Our kitchen');
  await userEvent.click(finish);
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  const sent = api.requests.find((r) => r.url.endsWith('/onboard'));
  expect(await sent?.json()).toEqual({ name: 'Our kitchen', purpose: 'private_community' });
});

test('a 409 from onboard refreshes the instance and goes home', async () => {
  let onboarded = false;
  const api = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ onboarded })),
    '/api/auth/get-session': () => Response.json(admin),
    '/api/admin/instance/onboard': () => {
      onboarded = true;
      return jsonError(409, 'Already set up');
    },
  });
  const { router } = renderWithProviders(<SetupPage />, { route: '/setup' });
  await userEvent.click(await screen.findByRole('radio', { name: 'Just me' }));
  await userEvent.click(screen.getByRole('button', { name: 'Finish setup' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  expect(api.requests.filter((r) => r.url.endsWith('/api/instance')).length).toBeGreaterThan(1);
});

test('the setup page shows an error with Try again when the session fails to load', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ needsSetup: true, onboarded: false })),
    '/api/auth/get-session': () => jsonError(500, 'down'),
  });
  renderWithProviders(<SetupPage />);
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't reach this Tanoor");
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('focus moves to the step title when the step changes, not on first mount', async () => {
  let signedIn = false;
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ needsSetup: true, onboarded: false })),
    '/api/auth/get-session': () => (signedIn ? Response.json(admin) : signedOut()),
    '/api/auth/sign-up/email': () => Response.json({ token: null, user: { id: '1' } }),
    '/api/auth/sign-in/email': () => {
      signedIn = true;
      return Response.json({ token: 't', user: { id: '1' } });
    },
  });
  renderWithProviders(<SetupPage />);
  await screen.findByLabelText('Your name');
  expect(document.activeElement).toBe(document.body);
  await fillAccount();
  const title = await screen.findByRole('heading', { level: 2, name: "What's this Tanoor for?" });
  await waitFor(() => expect(document.activeElement).toBe(title));
});

test('only the code field is invalid after a wrong code', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ needsSetup: true, onboarded: false })),
    '/api/auth/get-session': signedOut,
    '/api/auth/sign-up/email': () => jsonError(400, "That setup code isn't right. Check the server log."),
  });
  renderWithProviders(<SetupPage />);
  await fillAccount();
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBeNull();
  expect(screen.getByLabelText('Setup code').getAttribute('aria-invalid')).toBe('true');
});
