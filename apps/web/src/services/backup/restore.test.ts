import { expect, test } from 'bun:test';
import { fakeApi } from '@/testing';
import { canRestore, RESTORE_WORD, RestoreError, restoreBackup } from './restore';

const file = new File([new Uint8Array([1, 2, 3])], 'tanoor-backup.tar.gz', { type: 'application/gzip' });

test('restoring needs a file and the exact word', () => {
  expect(canRestore(null, RESTORE_WORD)).toBe(false);
  expect(canRestore(file, '')).toBe(false);
  expect(canRestore(file, 'restore')).toBe(false);
  expect(canRestore(file, ' RESTORE')).toBe(false);
  expect(canRestore(file, 'RESTORE')).toBe(true);
});

test('the file is posted as gzip and the result returned', async () => {
  const fake = fakeApi({
    '/api/admin/restore': () => Response.json({ restored: { users: 2 }, signedOut: true }),
  });
  expect(await restoreBackup(file)).toEqual({ restored: { users: 2 }, signedOut: true });
  const req = fake.requests[0];
  expect([req?.method, req?.headers.get('content-type')]).toEqual(['POST', 'application/gzip']);
  expect((await req?.arrayBuffer())?.byteLength).toBe(3);
});

test("a refusal carries the server's message and status", async () => {
  fakeApi({ '/api/admin/restore': () => Response.json({ error: 'This is not a Tanoor backup.' }, { status: 400 }) });
  const err = await restoreBackup(file).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(RestoreError);
  expect([(err as RestoreError).message, (err as RestoreError).status]).toEqual(['This is not a Tanoor backup.', 400]);
});
