import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, jsonError, renderWithProviders } from '@/testing';
import { InstanceSettingsPage } from './InstanceSettingsPage';

const settings = {
  name: 'Tanoor',
  purpose: 'private_community',
  registration: 'invite_only',
  exploreSignedOut: false,
  reportButton: true,
  defaultMeasurement: 'metric',
  features: { subscriptions: true },
};

const usage = {
  users: { used: 1, limit: 100, level: 'ok' },
  storage: { usedBytes: 0, limitBytes: 10 * 1024 ** 3, level: 'ok' },
};

function api(patch?: (req: Request) => Response): ReturnType<typeof fakeApi> {
  let current = { ...settings };
  return fakeApi({
    '/api/admin/invites': () => Response.json([]),
    '/api/admin/usage': () => Response.json(usage),
    '/api/admin/instance': async (req) => {
      if (req.method === 'PATCH') {
        if (patch) return patch(req);
        current = { ...current, ...(await req.json()) };
      }
      return Response.json(current);
    },
  });
}

test('Save is disabled until something changes; saving "Anyone" sends only that field and announces it', async () => {
  const fake = api();
  renderWithProviders(<InstanceSettingsPage />);
  const save = (await screen.findByRole('button', { name: 'Save changes' })) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  expect(screen.queryByText(/Anyone on the internet/)).toBeNull();

  await userEvent.click(screen.getByRole('combobox', { name: 'Who can create an account' }));
  await userEvent.click(await screen.findByRole('option', { name: 'Anyone' }));
  expect(screen.getByText(/Anyone on the internet can create an account/)).toBeTruthy();
  expect(save.disabled).toBe(false);
  await userEvent.click(save);

  await waitFor(() => expect(screen.getByRole('status', { name: '' }).textContent).toBe('Saved.'));
  const sent = fake.requests.find((r) => r.method === 'PATCH');
  expect(await sent?.json()).toEqual({ registration: 'open' });
  await waitFor(() => expect(save.disabled).toBe(true));
});

test('the subscriptions switch is shown disabled and reflects the stored flag', async () => {
  api();
  renderWithProviders(<InstanceSettingsPage />);
  const sw = await screen.findByRole('switch', { name: 'Subscriptions (not available yet)' });
  expect((sw as HTMLButtonElement).disabled).toBe(true);
  expect(sw.getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('switch', { name: 'Show the Report button on recipes' }).getAttribute('aria-checked')).toBe(
    'true',
  );
});

test('a failed save shows an alert and keeps the draft', async () => {
  api(() => jsonError(500, 'boom'));
  renderWithProviders(<InstanceSettingsPage />);
  const name = await screen.findByLabelText('Name');
  await userEvent.clear(name);
  await userEvent.type(name, 'Our kitchen');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't save");
  expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Our kitchen');
});

test('a failed load shows an error with Try again', async () => {
  fakeApi({ '/api/admin/instance': () => jsonError(500, 'down') });
  renderWithProviders(<InstanceSettingsPage />);
  const alert = await screen.findByRole('alert');
  expect(within(alert).getByText("Couldn't load the settings.")).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('a blank name shows an error and keeps Save disabled even when another field changed', async () => {
  const mock = api();
  renderWithProviders(<InstanceSettingsPage />);
  const name = await screen.findByLabelText('Name');
  await userEvent.clear(name);
  expect(screen.getByText('Give this Tanoor a name.')).toBeTruthy();
  expect(name.getAttribute('aria-invalid')).toBe('true');
  await userEvent.click(screen.getByRole('switch', { name: 'Show the Report button on recipes' }));
  const save = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  expect(screen.getByText('Save is off until this Tanoor has a name.')).toBeTruthy();
  expect(mock.requests.some((r) => r.method === 'PATCH')).toBe(false);
  await userEvent.type(name, 'Back');
  expect(screen.queryByText('Give this Tanoor a name.')).toBeNull();
  expect((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(false);
});

test('while the settings and the invites load, each shows a skeleton with a Loading… status', async () => {
  fakeApi({
    '/api/admin/instance': () => new Promise<Response>(() => {}),
  });
  const first = renderWithProviders(<InstanceSettingsPage />);
  const status = await screen.findByRole('status');
  expect(status.textContent).toBe('Loading…');
  expect(status.closest('[aria-busy="true"]')?.querySelector('[data-slot="content-skeleton"]')).toBeTruthy();
  first.unmount();

  fakeApi({
    '/api/admin/instance': () => Response.json(settings),
    '/api/admin/invites': () => new Promise<Response>(() => {}),
  });
  renderWithProviders(<InstanceSettingsPage />);
  await screen.findByRole('heading', { name: 'Invite links' });
  const loading = (await screen.findAllByRole('status')).find((s: HTMLElement) => s.textContent === 'Loading…');
  expect(loading?.closest('[aria-busy="true"]')?.querySelector('[data-slot="content-skeleton"]')).toBeTruthy();
});

test('Save says why it is off, then flags unsaved changes', async () => {
  api();
  renderWithProviders(<InstanceSettingsPage />);
  const save = (await screen.findByRole('button', { name: 'Save changes' })) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  expect(screen.getByText('No changes to save')).toBeTruthy();
  await userEvent.click(screen.getByRole('switch', { name: 'Show the Report button on recipes' }));
  expect(save.disabled).toBe(false);
  expect(screen.getByText('Unsaved changes')).toBeTruthy();
  expect(screen.queryByText('No changes to save')).toBeNull();
});

test('the default unit system for new accounts is a setting', async () => {
  const fake = api();
  renderWithProviders(<InstanceSettingsPage />);
  await userEvent.click(await screen.findByRole('radio', { name: 'US customary (oz, lb, cups, spoons)' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(fake.requests.some((r) => r.method === 'PATCH')).toBe(true));
  expect(await fake.requests.find((r) => r.method === 'PATCH')?.json()).toEqual({ defaultMeasurement: 'imperial' });
});
