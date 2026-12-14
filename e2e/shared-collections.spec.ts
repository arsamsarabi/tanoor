import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack: the admin that spec created shares a collection with a
// new cook, who then adds a recipe of their own. It can run again: each run makes its own uniquely named things.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const password = 'correct horse battery';

// Better Auth allows three sign-ins per ten seconds from one address, and the specs before this one use them.
const RATE_WINDOW_MS = 11_000;

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  for (let attempt = 1; ; attempt++) {
    const answered = page.waitForResponse((r) => r.url().endsWith('/api/auth/sign-in/email'));
    await page.getByRole('button', { name: 'Sign in' }).click();
    if ((await answered).status() !== 429 || attempt === 3) break;
    await page.waitForTimeout(RATE_WINDOW_MS);
  }
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

const recipeData = (name: string): Record<string, unknown> => ({
  name,
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [],
  recipeInstructions: [],
  recipeYield: null,
  prepTime: null,
  cookTime: null,
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: [],
  allergens: [],
  difficulty: null,
  notes: null,
  citation: null,
  additionalProperty: [],
});

async function made(page: Page, path: string, data: unknown): Promise<string> {
  const res = await page.request.post(path, { data });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

test('@shared-collections view by default; a member adds once the owner allows it', async ({
  page,
  browser,
  baseURL,
}) => {
  // Axe runs in ten palettes at each checkpoint, so the journey needs more than the default 30 s.
  test.setTimeout(240_000);
  const stamp = Date.now();
  const household = `Kitchen ${stamp}`;
  const collection = `Family ${stamp}`;
  const email = `sol-${stamp}@example.com`;

  await signIn(page, admin.email);
  const user = await page.request.post('/api/auth/admin/create-user', {
    headers: { origin: baseURL ?? '' },
    data: { email, password, name: 'Sol', role: 'user' },
  });
  expect(user.ok()).toBe(true);
  const hid = await made(page, '/api/households', { name: household });
  const invite = await page.request.post(`/api/households/${hid}/invites`, { data: { roleName: 'member' } });
  const { code } = (await invite.json()) as { code: string };
  const cid = await made(page, '/api/collections', { name: collection });

  const context = await browser.newContext({ baseURL: baseURL ?? '' });
  const cook = await context.newPage();
  await signIn(cook, email);
  expect((await cook.request.post('/api/household-invites/accept', { data: { code } })).status()).toBe(200);
  const mine = `Sol stew ${stamp}`;
  const rid = await made(cook, '/api/recipes', recipeData(mine));

  await page.goto(`/collections/${cid}`);
  const openShare = async (): Promise<void> => {
    await page.getByRole('button', { name: 'Share with household' }).click();
  };
  await test.step('shared: view only', async () => {
    await openShare();
    await page.getByRole('switch', { name: `Share with ${household}` }).click();
    await expect(page.getByRole('combobox', { name: `What ${household} can do` })).toHaveText('Can view');
    await expectNoAxeViolations(page, 'share a collection');
    await cook.goto(`/households/${hid}`);
    await cook.getByRole('link', { name: collection }).click();
    await expect(cook.getByText('Shared with your household. You can look, not change it.')).toBeVisible();
    await expectNoAxeViolations(cook, 'a shared collection');
  });

  await test.step('the owner allows adding; the member adds from Organise', async () => {
    await page.getByRole('combobox', { name: `What ${household} can do` }).click();
    const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/grants/'));
    await page.getByRole('option', { name: 'Can add recipes' }).click();
    expect((await saved).status()).toBe(204);
    await cook.goto(`/recipes/${rid}`);
    await cook.getByRole('button', { name: 'More actions' }).click();
    await cook.getByRole('menuitem', { name: 'Organise' }).click();
    const box = cook.getByRole('checkbox', { name: new RegExp(`^${collection}, by `) });
    await box.click();
    await expect(box).toBeChecked();
    await expectNoAxeViolations(cook, 'organise with a shared collection');
    await cook.goto(`/collections/${cid}`);
    await expect(cook.getByRole('link', { name: mine })).toBeVisible();
  });
  await context.close();
});
