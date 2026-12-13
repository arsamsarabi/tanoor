import { expect, test } from 'bun:test';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, renderWithProviders, signedOut } from '@/testing';
import { RecipeActions } from './RecipeActions';

const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const recipe = (over: Record<string, unknown> = {}): never =>
  ({ id: ID, name: 'Pancakes', isOwner: false, ...over }) as never;
const signedIn = (): Response => Response.json({ user: { id: '2', name: 'Bo', emailVerified: true }, session: {} });

function api(
  opts: { report?: boolean; session?: () => Response; post?: () => Response } = {},
): ReturnType<typeof fakeApi> {
  return fakeApi({
    '/api/instance': () => Response.json(instanceBody({ reportButton: opts.report ?? true })),
    '/api/auth/get-session': opts.session ?? signedIn,
    [`/api/recipes/${ID}/report`]: opts.post ?? (() => new Response(null, { status: 204 })),
  });
}

async function openReport(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'More actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Report' }));
}

test('sends the chosen reason and note, then thanks the reporter', async () => {
  const fake = api();
  renderWithProviders(<RecipeActions recipe={recipe()} />);
  await openReport();
  const sheet = await screen.findByRole('dialog');
  const send = within(sheet).getByRole('button', { name: 'Send report' }) as HTMLButtonElement;
  expect(send.disabled).toBe(true);
  await userEvent.click(within(sheet).getByRole('radio', { name: 'Spam or advertising' }));
  await userEvent.type(within(sheet).getByRole('textbox'), '  Selling things ');
  await userEvent.click(send);
  expect(await within(sheet).findByText('Thanks. An admin will take a look.')).toBeTruthy();
  expect(await fake.requests.find((r) => r.method === 'POST')?.json()).toEqual({
    reason: 'spam',
    note: 'Selling things',
  });
});

test('it is offered only to a signed-in cook, on someone else recipe, with the setting on', async () => {
  for (const [name, opts, own] of [
    ['setting off', { report: false }, false],
    ['signed out', { session: signedOut }, false],
    ['own recipe', {}, true],
  ] as const) {
    api(opts);
    const { unmount } = renderWithProviders(<RecipeActions recipe={recipe({ isOwner: own })} />);
    await new Promise((r) => setTimeout(r, 50));
    const more = screen.queryByRole('button', { name: 'More actions' });
    if (more) await userEvent.click(more);
    expect(screen.queryByRole('menuitem', { name: 'Report' }), name).toBeNull();
    unmount();
  }
});

test('a failure and the rate limit are said plainly, and the form stays', async () => {
  api({ post: () => Response.json({ error: 'Too many reports. Try again later.' }, { status: 429 }) });
  renderWithProviders(<RecipeActions recipe={recipe()} />);
  await openReport();
  const sheet = await screen.findByRole('dialog');
  await userEvent.click(within(sheet).getByRole('radio', { name: 'Something else' }));
  await userEvent.click(within(sheet).getByRole('button', { name: 'Send report' }));
  expect((await within(sheet).findByRole('alert')).textContent).toContain("You've sent a lot of reports");
  expect(within(sheet).getByRole('button', { name: 'Send report' })).toBeTruthy();
});
