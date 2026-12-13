import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { isRedirect } from '@tanstack/react-router';
import { fakeApi, jsonError, signedOut } from '@/testing';
import { welcomeGuard } from './welcome-guard';

const cook = (): Response => Response.json({ user: { id: '1', name: 'Ada' }, session: {} });

/** Where the guard sends this visitor, or null to let them through. */
async function run(session: () => Response, onboarding: () => Response): Promise<string | null> {
  fakeApi({ '/api/auth/get-session': session, '/api/me/onboarding': onboarding });
  try {
    await welcomeGuard(new QueryClient());
    return null;
  } catch (e: unknown) {
    if (!isRedirect(e)) throw e;
    return e.options.to ?? null;
  }
}

test('only a signed-in cook the server says is not done goes to the welcome', async () => {
  expect(await run(cook, () => Response.json({ done: false }))).toBe('/welcome');
  expect(await run(cook, () => Response.json({ done: true }))).toBeNull();
  expect(await run(signedOut, () => Response.json({ done: false }))).toBeNull();
});

test('a failed read never blocks', async () => {
  expect(await run(cook, () => jsonError(500, 'broken'))).toBeNull();
  expect(
    await run(cook, () => {
      throw new TypeError('offline');
    }),
  ).toBeNull();
});
