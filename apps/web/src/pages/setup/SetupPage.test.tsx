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
    '/api/auth/sign-up/email': () =>
      jsonError(400, "That setup code isn't right. Check the server log.", 'WRONG_SETUP_CODE'),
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
  renderWithProviders(<SetupPage />, { route: '/setup' });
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
  const title = await screen.findByRole('heading', { level: 2, name: 'Get your Tanoor ready' });
  await waitFor(() => expect(document.activeElement).toBe(title));
  const sent = api.requests.find((r) => r.url.endsWith('/onboard'));
  expect(await sent?.json()).toEqual({ name: 'Our kitchen', purpose: 'private_community' });
});

test('a 409 from onboard refreshes the instance and goes to the library', async () => {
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
  await waitFor(() => expect(router.state.location.pathname).toBe('/recipes'));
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
    '/api/auth/sign-up/email': () =>
      jsonError(400, "That setup code isn't right. Check the server log.", 'WRONG_SETUP_CODE'),
  });
  renderWithProviders(<SetupPage />);
  await fillAccount();
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBeNull();
  expect(screen.getByLabelText('Setup code').getAttribute('aria-invalid')).toBe('true');
});

test('an admin who reloads mid-setup lands on step 2 without a focus jump', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ onboarded: false })),
    '/api/auth/get-session': () => Response.json(admin),
  });
  renderWithProviders(<SetupPage />, { route: '/setup' });
  await screen.findByRole('heading', { level: 2, name: "What's this Tanoor for?" });
  await new Promise((r) => setTimeout(r, 50));
  expect(document.activeElement).toBe(document.body);
});

test('an error without the setup-code code marks the account fields, not the code', async () => {
  fakeApi({
    '/api/instance': () => Response.json(instanceBody({ needsSetup: true, onboarded: false })),
    '/api/auth/get-session': signedOut,
    '/api/auth/sign-up/email': () => jsonError(400, 'Another setup code problem, in words', 'USER_ALREADY_EXISTS'),
  });
  renderWithProviders(<SetupPage />);
  await fillAccount();
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Setup code').getAttribute('aria-invalid')).toBeNull();
});

test('after sign-up works but sign-in fails, the details lock and a retry signs in with them', async () => {
  let signInOk = false;
  const api = fakeApi({
    '/api/instance': () => Response.json(instanceBody({ needsSetup: true, onboarded: false })),
    '/api/auth/get-session': () => (signInOk ? Response.json(admin) : signedOut()),
    '/api/auth/sign-up/email': () => Response.json({ token: null, user: { id: '1' } }),
    '/api/auth/sign-in/email': () => {
      if (!signInOk) return jsonError(500, 'down');
      return Response.json({ token: 't', user: { id: '1' } });
    },
  });
  renderWithProviders(<SetupPage />);
  await fillAccount();
  await screen.findByRole('alert');
  for (const label of ['Your name', 'Email', 'Password', 'Setup code'])
    expect((screen.getByLabelText(label) as HTMLInputElement).readOnly).toBe(true);
  expect(screen.getByText(/Your account is created/)).toBeTruthy();
  signInOk = true;
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByRole('radio', { name: 'Just me' })).toBeTruthy();
  const signIns = api.requests.filter((r) => r.url.endsWith('/sign-in/email'));
  expect(signIns.length).toBe(2);
  expect(await signIns[1]?.json()).toEqual({ email: 'ada@example.com', password: 'correct horse battery' });
});

test('while the instance and then the session load, the card shows a skeleton with a Loading… status', async () => {
  let releaseInstance: () => void = () => {};
  fakeApi({
    '/api/instance': () =>
      new Promise<Response>((resolve) => {
        releaseInstance = () => resolve(Response.json(instanceBody({ needsSetup: true, onboarded: false })));
      }),
    '/api/auth/get-session': () => new Promise<Response>(() => {}),
  });
  renderWithProviders(<SetupPage />);
  for (let n = 0; n < 2; n++) {
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('Loading…');
    expect(status.closest('[aria-busy="true"]')?.querySelector('[data-slot="content-skeleton"]')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Set up Tanoor' })).toBeTruthy();
    releaseInstance();
  }
});

/** Onboards as the signed-in admin, with the instance then reporting `after`. */
async function finishSetup(after: Parameters<typeof instanceBody>[0]): Promise<ReturnType<typeof renderWithProviders>> {
  let onboarded = false;
  fakeApi({
    '/api/instance': () => Response.json(instanceBody(onboarded ? after : { onboarded: false })),
    '/api/auth/get-session': () => Response.json(admin),
    '/api/admin/instance/onboard': () => {
      onboarded = true;
      return Response.json({});
    },
    '/api/admin/invites': () =>
      Response.json(
        {
          invite: { id: 'a1', createdAt: '2026-12-10T10:00:00Z', expiresAt: '2026-12-17T10:00:00Z' },
          url: 'http://localhost/sign-up?invite=abc',
        },
        { status: 201 },
      ),
  });
  const rendered = renderWithProviders(<SetupPage />, { route: '/setup' });
  await userEvent.click(await screen.findByRole('radio', { name: 'Just me' }));
  await userEvent.click(screen.getByRole('button', { name: 'Finish setup' }));
  await screen.findByRole('heading', { level: 2, name: 'Get your Tanoor ready' });
  return rendered;
}

test('the last step offers an invite and explains missing email, then opens the library', async () => {
  const { router } = await finishSetup({ registration: 'invite_only', passwordReset: false });
  expect(screen.getByRole('heading', { name: "Email isn't set up" })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Backup and restore' }).getAttribute('href')).toBe('/admin/backup');
  await userEvent.click(screen.getByRole('button', { name: 'Create invite link' }));
  const link = (await screen.findByLabelText('Invite link')) as HTMLInputElement;
  expect(link.value).toBe('http://localhost/sign-up?invite=abc');
  await userEvent.click(screen.getByRole('link', { name: 'Go to your library' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/recipes'));
});

test('a single-user instance with email shows only the backup pointer', async () => {
  await finishSetup({ registration: 'single_user', passwordReset: true });
  expect(screen.queryByRole('button', { name: 'Create invite link' })).toBeNull();
  expect(screen.queryByRole('heading', { name: "Email isn't set up" })).toBeNull();
  expect(screen.getByRole('link', { name: 'Backup and restore' })).toBeTruthy();
});
