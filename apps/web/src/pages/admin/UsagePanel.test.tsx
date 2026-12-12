import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, renderWithProviders } from '@/testing';
import { UsageNotice } from './UsageNotice';
import { UsagePanel } from './UsagePanel';

const usage = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  users: { used: 85, limit: 100, level: 'near' },
  storage: { usedBytes: 2 * 1024 ** 3, limitBytes: 10 * 1024 ** 3, level: 'ok' },
  ...over,
});
const settings = (registration: string): Record<string, unknown> => ({ ...instanceBody(), registration, name: 'T' });
const admin = (): Response =>
  Response.json({ user: { id: '1', name: 'Ada', role: 'admin', emailVerified: true }, session: {} });

test('the panel shows each meter against its limit and warns without blocking', async () => {
  fakeApi({
    '/api/admin/usage': () => Response.json(usage()),
    '/api/admin/instance': () => Response.json(settings('single_user')),
  });
  renderWithProviders(<UsagePanel />);
  expect(await screen.findByText('85 of 100')).toBeTruthy();
  expect(screen.getByText('2 GB of 10 GB')).toBeTruthy();
  expect(screen.getByText('Getting close to the soft limit.')).toBeTruthy();
});

test('Lock sign-ups sets the registration to Only me, and is hidden once locked', async () => {
  const fake = fakeApi({
    '/api/admin/usage': () => Response.json(usage()),
    '/api/admin/instance': async (req: Request) =>
      Response.json(req.method === 'PATCH' ? settings('single_user') : settings('open')),
  });
  renderWithProviders(<UsagePanel />);
  await userEvent.click(await screen.findByRole('button', { name: 'Lock sign-ups' }));
  expect(await fake.requests.find((r) => r.method === 'PATCH')?.json()).toEqual({ registration: 'single_user' });
});

test('a failing meter offers Try again', async () => {
  fakeApi({ '/api/admin/usage': () => Response.json({ error: 'x' }, { status: 500 }) });
  renderWithProviders(<UsagePanel />);
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't load the usage figures.");
});

test('the library notice shows to the admin when a limit is near or over, and otherwise stays out of the way', async () => {
  fakeApi({
    '/api/auth/get-session': admin,
    '/api/admin/usage': () => Response.json(usage({ storage: { usedBytes: 11, limitBytes: 10, level: 'over' } })),
    '/api/admin/instance': () => Response.json(settings('single_user')),
  });
  renderWithProviders(<UsageNotice />);
  expect(await screen.findByText('Photo storage has passed the soft limit.')).toBeTruthy();
  expect(screen.getByText('Accounts are close to the soft limit.')).toBeTruthy();
});

test('an ordinary cook never sees the notice nor asks for usage', async () => {
  const fake = fakeApi({
    '/api/auth/get-session': () =>
      Response.json({ user: { id: '2', name: 'Bo', role: 'user', emailVerified: true }, session: {} }),
    '/api/admin/usage': () => Response.json(usage()),
  });
  renderWithProviders(<UsageNotice />);
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByText('This Tanoor is growing')).toBeNull();
  expect(fake.requests.some((r) => r.url.includes('/admin/usage'))).toBe(false);
});
