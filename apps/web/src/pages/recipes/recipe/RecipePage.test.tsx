import { beforeEach, expect, test } from 'bun:test';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from '@/components/ui/sonner';
import { isCountable, VIEW_DWELL_MS } from '@/hooks';
import { fakeApi, instanceBody, renderWithProviders, signedOut } from '@/testing';
import { RecipePage } from './RecipePage';

/** The unit system the fake instance and cook choose; tests that are not about units show amounts as written. */
const units: { default: string; own: string | null } = { default: 'as_authored', own: null };
const views = { on: false };
beforeEach(() => {
  units.default = 'as_authored';
  units.own = null;
  views.on = false;
});
const ID = '7b0c9a52-3f1e-4c55-9d8e-2f7a1b6c4d10';
const COPY = '0d7e5b1a-9c2f-4e8d-8a6b-3f1c2d4e5a60';
const ORIGINAL = '5a4b3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d';
const signedIn = (): Response => Response.json({ user: { id: '2', name: 'Bo', emailVerified: true }, session: {} });

const recipe = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID,
  name: 'Pancakes',
  description: 'Thin ones.',
  image: null,
  gallery: [],
  recipeIngredient: [
    {
      name: null,
      items: [
        {
          id: crypto.randomUUID(),
          name: 'flour',
          quantity: { value: 1.5 },
          unitText: 'cups',
          preparation: 'sifted',
          optional: false,
          alternatives: [{ name: 'oat flour', quantity: { value: 2 }, unitText: 'cups', preparation: null }],
        },
        {
          id: crypto.randomUUID(),
          name: 'salt',
          quantity: null,
          unitText: null,
          preparation: null,
          optional: true,
          alternatives: [],
        },
      ],
    },
  ],
  recipeInstructions: [
    { name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Whisk.', image: null }] },
    { name: 'Cooking', itemListElement: [{ id: crypto.randomUUID(), text: 'Fry.', image: null }] },
  ],
  recipeYield: { value: 4, unitText: 'servings' },
  prepTime: 'PT10M',
  cookTime: 'PT1H20M',
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: ['VegetarianDiet'],
  allergens: ['eggs', 'milk'],
  difficulty: null,
  notes: null,
  citation: null,
  additionalProperty: [],
  author: { name: 'Ada' },
  visibility: 'private',
  version: 1,
  isOwner: false,
  isBasedOn: null,
  isBasedOnUrl: null,
  unverifiedFields: [],
  unparsedIngredientIds: [],
  dateCreated: '2026-12-06T10:00:00.000Z',
  dateModified: '2026-12-06T10:00:00.000Z',
  datePublished: null,
  ...over,
});

function show(over: Record<string, unknown> = {}, session = signedIn): ReturnType<typeof fakeApi> {
  return fakeApi({
    '/api/instance': () => Response.json(instanceBody({ defaultMeasurement: units.default, viewCounts: views.on })),
    '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [], measurement: units.own }),
    '/api/auth/get-session': session,
    [`/api/recipes/${ID}`]: (req: Request) =>
      req.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json(recipe(over)),
    [`/api/recipes/${ID}/adaptations`]: () => Response.json(recipe({ id: COPY, isOwner: true }), { status: 201 }),
    '/api/recipes': () => Response.json([]),
    [`/api/views/recipes/${ID}`]: () => new Response(null, { status: 204 }),
  });
}

const jsonLd = (): HTMLScriptElement | null => document.querySelector('script[type="application/ld+json"]');
const noindex = (): Element | null => document.querySelector('meta[name="robots"][content="noindex"]');

test('ingredients in order with amounts, optional and alternatives; numbered steps; labels with disclaimer', async () => {
  show();
  renderWithProviders(<RecipePage recipeId={ID} />);
  const ingredients = await screen.findByRole('region', { name: 'Ingredients' });
  expect(
    within(ingredients)
      .getAllByRole('listitem')
      .map((li: HTMLElement) => li.textContent),
  ).toEqual(['1½ cups flour, sifted or 2 cups oat flour', 'salt (optional)']);
  const method = screen.getByRole('region', { name: 'Method' });
  const lists = within(method).getAllByRole('list');
  expect(lists.map((ol: HTMLElement) => ol.getAttribute('start'))).toEqual(['1', '2']);
  expect(within(method).getByRole('heading', { name: 'Cooking' })).toBeTruthy();
  expect(screen.getByText('1 h 30 min')).toBeTruthy();
  const labels = screen.getByRole('region', { name: 'Diets and allergens' });
  expect(labels.textContent).toContain('Suitable for: Vegetarian');
  expect(labels.textContent).toContain('Contains: Eggs, Milk');
  expect(labels.textContent).toContain('They are not a guarantee');
});

test('the title card: the info row captions each value, and parts with nothing to show are left out', async () => {
  show();
  const { unmount } = renderWithProviders(<RecipePage recipeId={ID} />);
  const prep = await screen.findByText('Prep');
  expect(prep.tagName).toBe('DT');
  expect(prep.nextElementSibling?.textContent).toBe('10 min');
  expect(screen.getByText('Cook', { selector: 'dt' }).nextElementSibling?.textContent).toBe('1 h 20 min');
  expect(screen.getByText('Total').nextElementSibling?.textContent).toBe('1 h 30 min');
  expect(screen.getByText('servings').nextElementSibling?.textContent).toBe('4');
  expect(screen.getByText('Thin ones.')).toBeTruthy();
  unmount();

  show({ description: null, recipeYield: null, prepTime: null, cookTime: null });
  renderWithProviders(<RecipePage recipeId={ID} />);
  const title = await screen.findByRole('heading', { level: 1, name: 'Pancakes' });
  const card = title.parentElement as HTMLElement;
  expect(card.querySelector('dl')).toBeNull();
  expect([...card.querySelectorAll('p')].every((p: HTMLParagraphElement) => p.textContent !== '')).toBe(true);
  expect(screen.queryByText('Thin ones.')).toBeNull();
});

test('headings: the title is the h1, Ingredients and Method h2s, named groups h3s', async () => {
  const groups = recipe().recipeIngredient as { items: unknown[] }[];
  show({ recipeIngredient: [{ ...groups[0], name: 'Batter' }] });
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Pancakes');
  expect(screen.getAllByRole('heading', { level: 2 }).map((h: HTMLElement) => h.textContent)).toEqual([
    'Ingredients',
    'Method',
    'Diets and allergens',
  ]);
  expect(screen.getAllByRole('heading', { level: 3 }).map((h: HTMLElement) => h.textContent)).toEqual([
    'Batter',
    'Cooking',
  ]);
});

test('Cook is the one primary action, a link to cooking mode for the owner, another cook and a visitor', async () => {
  const cook = (): Promise<HTMLElement> => screen.findByRole('link', { name: 'Cook' });
  show({ isOwner: true });
  const { unmount } = renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  const link = await cook();
  expect(link.getAttribute('href')).toBe(`/recipes/${ID}/cook`);
  expect(link.dataset.variant).toBe('default');
  expect(screen.getByRole('link', { name: 'Edit' }).dataset.variant).toBe('outline');
  for (const name of ['Share', 'More actions'])
    expect(screen.getByRole('button', { name }).dataset.variant).toBe('outline');
  unmount();

  show({ visibility: 'public' });
  const other = renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  expect((await screen.findByRole('button', { name: 'Adapt' })).dataset.variant).toBe('outline');
  expect((await cook()).dataset.variant).toBe('default');
  other.unmount();

  show({ visibility: 'public' }, signedOut);
  renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  expect((await cook()).getAttribute('href')).toBe(`/recipes/${ID}/cook`);
});

test("an action's icon is hidden from screen readers and leaves its name alone", async () => {
  show({ isOwner: true });
  renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  const edit = await screen.findByRole('link', { name: 'Edit' });
  const icon = edit.querySelector('svg');
  expect(icon?.getAttribute('aria-hidden')).toBe('true');
  expect(icon?.querySelector('title')).toBeNull();
});

test('the owner gets Edit, and History and Delete under More; Delete confirms, announces it, then goes to the library', async () => {
  const fake = show({ isOwner: true });
  const { router } = renderWithProviders(
    <>
      <RecipePage recipeId={ID} />
      <Toaster />
    </>,
    { route: `/recipes/${ID}` },
  );
  expect((await screen.findByRole('link', { name: 'Edit' })).getAttribute('href')).toBe(`/recipes/${ID}/edit`);
  expect(screen.queryByRole('button', { name: 'Adapt' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
  expect((await screen.findByRole('menuitem', { name: 'Full screen' })).getAttribute('href')).toMatch(/\/full$/);
  expect((await screen.findByRole('menuitem', { name: 'History' })).getAttribute('href')).toBe(
    `/recipes/${ID}/history`,
  );
  await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  const dialog = await screen.findByRole('alertdialog', { name: 'Delete Pancakes?' });
  expect(fake.requests.some((r) => r.method === 'DELETE')).toBe(false);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/recipes'));
  expect(fake.requests.some((r) => r.method === 'DELETE')).toBe(true);
  expect((await screen.findByText('Deleted Pancakes.')).closest('[aria-live="polite"]')).toBeTruthy();
});

test('others get Adapt, which opens the copy; signed out it is a sign-in link', async () => {
  show({ visibility: 'public' });
  const { router, unmount } = renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
  await userEvent.click(await screen.findByRole('button', { name: 'Adapt' }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/recipes/${COPY}`));
  unmount();

  show({ visibility: 'public' }, signedOut);
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect((await screen.findByRole('link', { name: 'Sign in to adapt' })).getAttribute('href')).toBe('/sign-in');
  expect(screen.queryByRole('button', { name: 'Adapt' })).toBeNull();
});

test('an adaptation credits its original, or says it is unavailable without naming it', async () => {
  const original = { id: ORIGINAL, name: 'Crêpes', author: { name: 'Cy' } };
  show({ isBasedOn: { recipe: original } });
  const { unmount } = renderWithProviders(<RecipePage recipeId={ID} />);
  const link = await screen.findByRole('link', { name: 'Crêpes' });
  expect(link.getAttribute('href')).toBe(`/recipes/${ORIGINAL}`);
  expect(screen.getByText(/by Cy/)).toBeTruthy();
  unmount();

  show({ isBasedOn: { recipe: null } });
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect(await screen.findByText('Adapted from a recipe that is no longer available.')).toBeTruthy();
  expect(screen.queryByText(/Crêpes/)).toBeNull();
});

test('JSON-LD only for Unlisted and Public; Unlisted and Followers also noindex', async () => {
  show({ visibility: 'private' });
  const first = renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { name: 'Pancakes' });
  expect(jsonLd()).toBeNull();
  expect(noindex()).toBeNull();
  first.unmount();

  show({ visibility: 'followers', isOwner: false });
  const followers = renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { name: 'Pancakes' });
  expect(jsonLd()).toBeNull();
  expect(noindex()).not.toBeNull();
  followers.unmount();

  show({ visibility: 'unlisted', isBasedOn: { recipe: { id: ORIGINAL, name: 'Crêpes', author: { name: 'Cy' } } } });
  const second = renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { name: 'Pancakes' });
  const ld = JSON.parse(jsonLd()?.textContent ?? '{}');
  expect(ld).toMatchObject({ '@type': 'Recipe', name: 'Pancakes', totalTime: 'PT1H30M', recipeYield: '4 servings' });
  expect(ld.isBasedOn).toBe(`http://localhost:3000/recipes/${ORIGINAL}`);
  expect(noindex()).not.toBeNull();
  second.unmount();

  show({ visibility: 'public', isBasedOn: { recipe: null } });
  renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { name: 'Pancakes' });
  expect(JSON.parse(jsonLd()?.textContent ?? '{}').isBasedOn).toBeUndefined();
  expect(noindex()).toBeNull();
});

test('loading shows a recipe-shaped skeleton, not Loading… text', async () => {
  fakeApi({ [`/api/recipes/${ID}`]: () => new Promise<Response>(() => undefined) });
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect((await screen.findByRole('status')).className).toContain('sr-only');
  expect(document.querySelector('[aria-busy="true"] [data-slot="content-skeleton"]')).not.toBeNull();
});

test('an unreadable recipe says so, without a retry', async () => {
  fakeApi({ [`/api/recipes/${ID}`]: () => Response.json({ error: 'Not found' }, { status: 404 }) });
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect((await screen.findByRole('alert')).textContent).toContain("This recipe doesn't exist");
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('JSON-LD stays one script even when the name tries to close it', async () => {
  const name = '</script><script>x</script>';
  show({ visibility: 'public', name });
  renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { name });
  const scripts = document.querySelectorAll('script[type="application/ld+json"]');
  expect(scripts).toHaveLength(1);
  expect(JSON.parse(scripts[0]?.textContent ?? '{}').name).toBe(name);
});

const [COVER, STEP_PHOTO, G1, G2] = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
];

test('the cover fills the hero band; without one the band stays plain', async () => {
  show({ image: COVER });
  const { unmount } = renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  const cover = (await screen.findByRole('img', { name: 'Pancakes' })) as HTMLImageElement;
  expect(cover.getAttribute('src')).toBe(`/api/media/${COVER}/display`);
  expect(cover.getAttribute('srcset')).toBe(`/api/media/${COVER}/thumb 480w, /api/media/${COVER}/display 1600w`);
  unmount();
  show();
  renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  await screen.findByRole('heading', { level: 1, name: 'Pancakes' });
  expect(screen.queryByRole('img', { name: 'Pancakes' })).toBeNull();
});

test('a step photo sits with its step; the gallery follows in order and opens larger', async () => {
  show({
    gallery: [G1, G2],
    recipeInstructions: [
      { name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Whisk.', image: STEP_PHOTO }] },
    ],
  });
  renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  const step = (await screen.findByText('Whisk.')).closest('li');
  expect(step && within(step).getByRole('img', { name: 'Step 1 of Pancakes' }).getAttribute('src')).toBe(
    `/api/media/${STEP_PHOTO}/display`,
  );
  const gallery = screen.getByRole('region', { name: 'More photos' });
  expect(
    within(gallery)
      .getAllByRole('img')
      .map((i) => i.getAttribute('src')),
  ).toEqual([`/api/media/${G1}/display`, `/api/media/${G2}/display`]);
  await userEvent.click(within(gallery).getByRole('button', { name: 'View photo 2 larger' }));
  expect(await screen.findByRole('heading', { name: 'Pancakes, photo 2' })).toBeTruthy();
});

test('JSON-LD lists the cover, then the gallery, as absolute URLs', async () => {
  show({ visibility: 'public', image: COVER, gallery: [G1] });
  renderWithProviders(<RecipePage recipeId={ID} />, { route: `/recipes/${ID}` });
  await waitFor(() => expect(jsonLd()).not.toBeNull());
  expect(JSON.parse(jsonLd()?.textContent ?? '{}').image).toEqual([
    `http://localhost:3000/api/media/${COVER}/display`,
    `http://localhost:3000/api/media/${G1}/display`,
  ]);
});

test('amounts follow the instance default, marked as approximate with what the author wrote', async () => {
  units.default = 'metric';
  show();
  renderWithProviders(<RecipePage recipeId={ID} />);
  const ingredients = await screen.findByRole('region', { name: 'Ingredients' });
  await waitFor(() => expect(within(ingredients).getAllByRole('listitem')[0]?.textContent).toContain('350 ml'));
  const flour = within(ingredients).getAllByRole('listitem')[0];
  expect(flour?.textContent).toContain('about 350 ml (Written as 1½ cups)');
  expect(flour?.textContent).toContain('470 ml oat flour (Written as 2 cups)');
  // The salt line has no amount and stays as it is.
  expect(within(ingredients).getAllByRole('listitem')[1]?.textContent).toBe('salt (optional)');
});

test('your own choice beats the instance default', async () => {
  units.default = 'metric';
  units.own = 'as_authored';
  show();
  renderWithProviders(<RecipePage recipeId={ID} />);
  const ingredients = await screen.findByRole('region', { name: 'Ingredients' });
  await waitFor(() => expect(within(ingredients).getAllByRole('listitem')[0]?.textContent).toContain('1½ cups'));
  expect(within(ingredients).getAllByRole('listitem')[0]?.textContent).not.toContain('Written as');
});

test('an unchecked import tells its owner what to check, flags the kept line and credits the source', async () => {
  // Fixed here: every recipe() call makes new line ids.
  const recipeIngredient = recipe().recipeIngredient as { items: { id: string }[] }[];
  const items = recipeIngredient[0]?.items ?? [];
  show({
    recipeIngredient,
    isOwner: true,
    isBasedOnUrl: 'https://example.com/pancakes',
    unverifiedFields: ['name', 'recipeIngredient'],
    unparsedIngredientIds: [items[1]?.id ?? ''],
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  const notice = await screen.findByRole('region', { name: 'Imported, not checked yet' });
  expect(notice.textContent).toContain('Check these: Name, Ingredients.');
  expect(within(notice).getByRole('button', { name: 'Mark as checked' })).toBeTruthy();
  expect(screen.getByText('Kept as written: check it').closest('li')?.textContent).toContain('salt');
  const source = screen.getByRole('link', { name: 'example.com' });
  expect(source.getAttribute('rel')).toBe('noopener noreferrer nofollow');
});

test('marking an import as checked moves focus to the confirmation', async () => {
  let checked = false;
  const unchecked = recipe({ isOwner: true, unverifiedFields: ['name'] });
  fakeApi({
    '/api/instance': () => Response.json(instanceBody()),
    '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [], measurement: null }),
    '/api/auth/get-session': signedIn,
    [`/api/recipes/${ID}`]: () => Response.json(checked ? { ...unchecked, unverifiedFields: [] } : unchecked),
    [`/api/recipes/${ID}/verify`]: () => {
      checked = true;
      return Response.json({ ...unchecked, unverifiedFields: [] });
    },
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Mark as checked' }));
  const done = await screen.findByText('Marked as checked.');
  await waitFor(() => expect(document.activeElement).toBe(done));
});

test('discarding an unchecked import asks first, then deletes the draft', async () => {
  const unchecked = recipe({ isOwner: true, unverifiedFields: ['name'] });
  const fake = fakeApi({
    '/api/instance': () => Response.json(instanceBody()),
    '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [], measurement: null }),
    '/api/auth/get-session': signedIn,
    [`/api/recipes/${ID}`]: (req: Request) =>
      req.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json(unchecked),
  });
  renderWithProviders(<RecipePage recipeId={ID} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Discard' }));
  const confirm = await screen.findByRole('alertdialog');
  expect(fake.requests.some((r: Request) => r.method === 'DELETE')).toBe(false);
  await userEvent.click(within(confirm).getByRole('button', { name: 'Discard' }));
  await waitFor(() => expect(fake.requests.some((r: Request) => r.method === 'DELETE')).toBe(true));
});

test('the author links to their public page when they have one, and is plain text otherwise', async () => {
  show({ author: { name: 'Ada', handle: 'ada' } });
  const first = renderWithProviders(<RecipePage recipeId={ID} />);
  const link = await screen.findByRole('link', { name: 'Ada' });
  expect(link.getAttribute('href')).toBe('/u/ada');
  first.unmount();
  show({ author: { name: 'Ada', handle: null } });
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect(await screen.findByText('By Ada')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Ada' })).toBeNull();
});

const sentViews = (net: ReturnType<typeof fakeApi>): number =>
  net.requests.filter((r) => r.method === 'POST' && r.url.includes('/api/views/recipes/')).length;
const waitDwell = (): Promise<void> => new Promise((done) => setTimeout(done, VIEW_DWELL_MS + 250));

test('a reader of a shared recipe reports one view after staying on the page', async () => {
  views.on = true;
  const net = show({ visibility: 'public', isOwner: false });
  renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { level: 1, name: 'Pancakes' });
  expect(sentViews(net)).toBe(0);
  await waitDwell();
  expect(sentViews(net)).toBe(1);
}, 15000);

test('the owner never reports a view and sees the count on a shared recipe', async () => {
  views.on = true;
  const net = show({ visibility: 'public', isOwner: true, viewCount: 3 });
  renderWithProviders(<RecipePage recipeId={ID} />);
  expect(await screen.findByText('3 views')).toBeTruthy();
  await waitDwell();
  expect(sentViews(net)).toBe(0);
}, 15000);

test('no count is shown when counting is off or the recipe is private', async () => {
  show({ visibility: 'public', isOwner: true, viewCount: 3 });
  const first = renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { level: 1, name: 'Pancakes' });
  expect(screen.queryByText('3 views')).toBeNull();
  first.unmount();
  views.on = true;
  show({ visibility: 'private', isOwner: true, viewCount: 0 });
  renderWithProviders(<RecipePage recipeId={ID} />);
  await screen.findByRole('heading', { level: 1, name: 'Pancakes' });
  expect(screen.queryByText(/\d+ views?/)).toBeNull();
});

test('only a visitor to a shared, visible recipe is countable', () => {
  const base = { isOwner: false, hidden: false, visibility: 'public' } as const;
  expect(isCountable(base, true)).toBe(true);
  expect(isCountable({ ...base, visibility: 'unlisted' }, true)).toBe(true);
  expect(isCountable(base, false)).toBe(false);
  expect(isCountable({ ...base, isOwner: true }, true)).toBe(false);
  expect(isCountable({ ...base, hidden: true }, true)).toBe(false);
  expect(isCountable({ ...base, visibility: 'private' }, true)).toBe(false);
  expect(isCountable({ ...base, visibility: 'followers' }, true)).toBe(false);
  expect(isCountable(undefined, true)).toBe(false);
});
