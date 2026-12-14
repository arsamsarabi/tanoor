import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HouseholdShare } from '@/components';
import { fakeApi, instanceBody, renderWithProviders, signedOut } from '@/testing';
import { HouseholdPage } from './HouseholdPage';
import { HouseholdsPage } from './HouseholdsPage';
import { JoinPage } from './JoinPage';

const signedIn = (): Response => Response.json({ user: { id: 'me', name: 'Ada', emailVerified: true }, session: {} });
const home = { id: 'h1', name: 'Home', image: null, roleName: 'owner', memberCount: 2 };
const detail = {
  ...home,
  member: [
    { id: 'me', name: 'Ada', roleName: 'owner', dateJoined: '2026-12-13T10:00:00.000Z' },
    { id: 'u2', name: 'Bo', roleName: 'member', dateJoined: '2026-12-13T10:00:00.000Z' },
  ],
};
const error = (status: number): Response => Response.json({ error: 'nope' }, { status });

test('households: a skeleton, then the list; a failed load offers Try again', async () => {
  fakeApi({ '/api/households': () => new Promise<Response>(() => undefined) });
  const loading = renderWithProviders(<HouseholdsPage />);
  await waitFor(() => expect(document.querySelector('[data-slot="content-skeleton"]')).not.toBeNull());
  loading.unmount();

  fakeApi({ '/api/households': () => Response.json([home]) });
  const listed = renderWithProviders(<HouseholdsPage />);
  expect(await screen.findByRole('link', { name: 'Home' })).toBeTruthy();
  listed.unmount();

  fakeApi({ '/api/households': () => error(500) });
  renderWithProviders(<HouseholdsPage />);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('a new invite shows its code once; the email field appears only with a mail server', async () => {
  let sent: unknown;
  const handlers = (passwordReset: boolean): Parameters<typeof fakeApi>[0] => ({
    '/api/households/h1': () => Response.json(detail),
    '/api/households/h1/shared': () => Response.json({ items: [], nextOffset: null }),
    '/api/households/h1/invites': async (req: Request) => {
      if (req.method === 'GET') return Response.json([]);
      sent = await req.json();
      const invite = { id: 'i1', roleName: 'member', email: null, expires: '2026-12-20T10:00:00.000Z' };
      return Response.json(
        {
          invite: { ...invite, dateCreated: '2026-12-13T10:00:00.000Z' },
          code: 'AAAA-BBBB-CCCC',
          url: 'http://localhost:3000/households/join?code=AAAA-BBBB-CCCC',
          emailed: false,
        },
        { status: 201 },
      );
    },
    '/api/instance': () => Response.json(instanceBody({ passwordReset })),
    '/api/auth/get-session': signedIn,
  });
  fakeApi(handlers(false));
  const first = renderWithProviders(<HouseholdPage householdId="h1" />);
  await userEvent.click(await screen.findByRole('button', { name: 'Create invite' }));
  expect(await screen.findByText('AAAA-BBBB-CCCC')).toBeTruthy();
  expect(sent).toEqual({ roleName: 'member' });
  expect(screen.queryByLabelText('Their email (optional)')).toBeNull();
  // The owner can remove the other member, and leave.
  expect(screen.getByRole('button', { name: 'Remove Bo' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Leave' })).toBeTruthy();
  first.unmount();

  fakeApi(handlers(true));
  renderWithProviders(<HouseholdPage householdId="h1" />);
  expect(await screen.findByLabelText('Their email (optional)')).toBeTruthy();
});

test('an owner can give the household a picture; a member sees it but cannot change it', async () => {
  const show = (over: object): ReturnType<typeof renderWithProviders> => {
    fakeApi({
      '/api/households/h1': () => Response.json({ ...detail, ...over }),
      '/api/households/h1/shared': () => Response.json({ items: [], nextOffset: null }),
      '/api/households/h1/invites': () => Response.json([]),
      '/api/instance': () => Response.json(instanceBody()),
      '/api/auth/get-session': signedIn,
    });
    return renderWithProviders(<HouseholdPage householdId="h1" />);
  };
  const owner = show({});
  expect(await screen.findByText('Add a photo')).toBeTruthy();
  owner.unmount();

  show({ roleName: 'member', image: 'pic-1' });
  await screen.findByRole('heading', { level: 1, name: 'Home' });
  expect(document.querySelector('img')?.getAttribute('src')).toBe('/api/media/pic-1/thumb');
  expect(screen.queryByText('Change photo')).toBeNull();
});

test('a household you are not in says so', async () => {
  fakeApi({ '/api/households/h1': () => error(404), '/api/auth/get-session': signedIn });
  renderWithProviders(<HouseholdPage householdId="h1" />);
  expect(await screen.findByText("This household doesn't exist, or you're not in it.")).toBeTruthy();
});

test('the join page waits for a press; signed out it offers sign-up with the code', async () => {
  const api = fakeApi({
    '/api/auth/get-session': signedIn,
    '/api/household-invites/accept': () => error(400),
  });
  const first = renderWithProviders(<JoinPage code="AAAA-BBBB-CCCC" />);
  const join = await screen.findByRole('button', { name: 'Join' });
  expect(api.requests.some((r) => r.method === 'POST')).toBe(false);
  await userEvent.click(join);
  expect(await screen.findByText(/That code didn't work/)).toBeTruthy();
  first.unmount();

  fakeApi({ '/api/auth/get-session': signedOut });
  renderWithProviders(<JoinPage code="AAAA-BBBB-CCCC" />);
  const link = await screen.findByRole('link', { name: 'Create account' });
  expect(link.getAttribute('href')).toBe('/sign-up?household=AAAA-BBBB-CCCC');
  // Signing in leaves this page, and the address no longer holds the code: it has to be written down here.
  expect(screen.getByText(/enter AAAA-BBBB-CCCC under Households/)).toBeTruthy();
});

test('the share switch grants and revokes; a viewer household is not offered', async () => {
  let grants: unknown[] = [];
  const methods: string[] = [];
  fakeApi({
    '/api/households': () => Response.json([home, { ...home, id: 'h2', name: 'Flat', roleName: 'viewer' }]),
    '/api/grants/recipe/r1': () => Response.json(grants),
    '/api/households/h1/grants/recipe/r1': (req: Request) => {
      methods.push(req.method);
      grants = req.method === 'PUT' ? [{ householdId: 'h1', permissions: {} }] : [];
      return new Response(null, { status: 204 });
    },
  });
  renderWithProviders(<HouseholdShare resourceType="recipe" resourceId="r1" />);
  const toggle = await screen.findByRole('switch', { name: 'Share with Home' });
  expect(screen.queryByRole('switch', { name: 'Share with Flat' })).toBeNull();
  await userEvent.click(toggle);
  await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));
  await userEvent.click(toggle);
  await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'));
  expect(methods).toEqual(['PUT', 'DELETE']);
});

test('sharing shows a failed load', async () => {
  fakeApi({ '/api/households': () => error(500), '/api/grants/recipe/r1': () => Response.json([]) });
  renderWithProviders(<HouseholdShare resourceType="recipe" resourceId="r1" />);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});

test('a shared collection is view only until its owner lets the household add', async () => {
  let permissions: Record<string, string> = {};
  const bodies: unknown[] = [];
  fakeApi({
    '/api/households': () => Response.json([home]),
    '/api/grants/collection/c1': () => Response.json([{ householdId: 'h1', permissions }]),
    '/api/households/h1/grants/collection/c1': async (req: Request) => {
      const body = (await req.json()) as { permissions: Record<string, string> };
      bodies.push(body);
      permissions = body.permissions;
      return new Response(null, { status: 204 });
    },
  });
  renderWithProviders(<HouseholdShare resourceType="collection" resourceId="c1" />);
  const level = await screen.findByRole('combobox', { name: 'What Home can do' });
  expect(level.textContent).toBe('Can view');
  await userEvent.click(level);
  await userEvent.click(await screen.findByRole('option', { name: 'Can add recipes' }));
  await waitFor(() => expect(level.textContent).toBe('Can add recipes'));
  expect(bodies).toEqual([
    { permissions: { owner: 'WritePermission', admin: 'WritePermission', member: 'WritePermission' } },
  ]);
});

test('the shared list loads more, and says where you may add', async () => {
  const item = (resourceId: string, name: string): Record<string, unknown> => ({
    resourceType: 'collection',
    resourceId,
    name,
    ownerName: 'Bo',
    isOwner: false,
    permissionType: 'WritePermission',
    permissions: {},
  });
  fakeApi({
    '/api/households/h1': () => Response.json(detail),
    '/api/households/h1/invites': () => Response.json([]),
    '/api/households/h1/shared': (req: Request) =>
      new URL(req.url).searchParams.get('offset') === '1'
        ? Response.json({ items: [item('c2', 'Baking')], nextOffset: null })
        : Response.json({ items: [item('c1', 'Weeknights')], nextOffset: 1 }),
    '/api/instance': () => Response.json(instanceBody({})),
    '/api/auth/get-session': signedIn,
  });
  renderWithProviders(<HouseholdPage householdId="h1" />);
  expect(await screen.findByRole('link', { name: 'Weeknights' })).toBeTruthy();
  expect(screen.getByText(/You can add recipes/)).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
  expect(await screen.findByRole('link', { name: 'Baking' })).toBeTruthy();
});
