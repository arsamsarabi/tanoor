import { expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { BackupPanel } from './BackupPanel';

const file = new File([new Uint8Array([31, 139, 8])], 'tanoor-backup-2026-12-12.tar.gz', { type: 'application/gzip' });

test('Download backup is a link to the backup route', () => {
  renderWithProviders(<BackupPanel />);
  return screen.findByRole('link', { name: 'Download backup' }).then((link) => {
    expect(link.getAttribute('href')).toBe('/api/admin/backup');
    expect(link.hasAttribute('download')).toBe(true);
  });
});

test('Restore stays off until a file is chosen, and Replace everything until RESTORE is typed', async () => {
  const fake = fakeApi({ '/api/admin/restore': () => Response.json({ restored: { users: 1 }, signedOut: true }) });
  const { router } = renderWithProviders(<BackupPanel />);
  const open = (await screen.findByRole('button', { name: /Restore from this file/ })) as HTMLButtonElement;
  expect(open.disabled).toBe(true);
  await userEvent.upload(screen.getByLabelText('Backup file'), file);
  expect(open.disabled).toBe(false);
  await userEvent.click(open);

  const dialog = await screen.findByRole('alertdialog', { name: 'Replace everything with this backup?' });
  expect(dialog.textContent).toContain('tanoor-backup-2026-12-12.tar.gz');
  expect(within(dialog).getByRole('link', { name: 'Download a backup first' }).getAttribute('href')).toBe(
    '/api/admin/backup',
  );
  const confirm = within(dialog).getByRole('button', { name: 'Replace everything' }) as HTMLButtonElement;
  const word = within(dialog).getByLabelText('Type RESTORE to confirm');
  await userEvent.type(word, 'restore');
  expect(confirm.disabled).toBe(true);
  await userEvent.clear(word);
  await userEvent.type(word, 'RESTORE');
  expect(confirm.disabled).toBe(false);
  expect(fake.requests.length).toBe(0);

  await userEvent.click(confirm);
  await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
  const sent = fake.requests.find((r) => r.url.endsWith('/api/admin/restore'));
  expect([sent?.method, sent?.headers.get('content-type')]).toEqual(['POST', 'application/gzip']);
});

test("a refusal shows the server's message, focuses it and changes nothing", async () => {
  fakeApi({
    '/api/admin/restore': () =>
      Response.json(
        { error: 'This backup was made with 7 database migrations and this Tanoor has 6.' },
        { status: 409 },
      ),
  });
  const { router } = renderWithProviders(<BackupPanel />);
  await userEvent.upload(await screen.findByLabelText('Backup file'), file);
  await userEvent.click(screen.getByRole('button', { name: /Restore from this file/ }));
  const dialog = await screen.findByRole('alertdialog');
  await userEvent.type(within(dialog).getByLabelText('Type RESTORE to confirm'), 'RESTORE');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Replace everything' }));

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('nothing was changed');
  expect(alert.textContent).toContain('7 database migrations and this Tanoor has 6.');
  await waitFor(() => expect(document.activeElement).toBe(alert));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(router.state.location.pathname).toBe('/');
});
