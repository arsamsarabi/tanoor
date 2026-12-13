import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack: the admin that spec created starts a household and
// adds a new cook. It can run again on that stack: each run makes its own uniquely named things.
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

test('@households invite a cook, share a recipe, revoke it', async ({ page, browser, baseURL }) => {
  // Axe runs in ten palettes at each checkpoint, so the journey needs more than the default 30 s.
  test.setTimeout(240_000);
  const stamp = Date.now();
  const household = `Home ${stamp}`;
  const name = `Household soup ${stamp}`;
  const email = `hal-${stamp}@example.com`;

  await signIn(page, admin.email);
  const made = await page.request.post('/api/auth/admin/create-user', {
    headers: { origin: baseURL ?? '' },
    data: { email, password, name: 'Hal', role: 'user' },
  });
  expect(made.ok()).toBe(true);
  const created = await page.request.post('/api/recipes', {
    data: {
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
    },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  let link = '';
  await test.step('start a household and make an invite', async () => {
    await page.goto('/households');
    await page.getByLabel('Household name').fill(household);
    await expectNoAxeViolations(page, 'households');
    await page.getByRole('button', { name: 'Create household' }).click();
    await expect(page.getByRole('heading', { level: 1, name: household })).toBeVisible();
    await page.getByRole('button', { name: 'Create invite' }).click();
    link = await page.getByRole('textbox', { name: 'Invite link' }).inputValue();
    expect(link).toContain('/households/join?code=');
    await expectNoAxeViolations(page, 'household');
  });

  await test.step('share the recipe from its Share sheet', async () => {
    await page.goto(`/recipes/${id}`);
    await page.getByRole('button', { name: 'Share' }).click();
    const toggle = page.getByRole('switch', { name: `Share with ${household}` });
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expectNoAxeViolations(page, 'share sheet with households');
    await page.keyboard.press('Escape');
  });

  const context = await browser.newContext({ baseURL: baseURL ?? '' });
  const cook = await context.newPage();
  await signIn(cook, email);
  const code = new URL(link).searchParams.get('code') ?? '';

  await test.step('nothing is visible before joining; the link waits for a press', async () => {
    expect((await cook.request.get(`/api/recipes/${id}`)).status()).toBe(404);
    await cook.goto(`/households/join?code=${code}`);
    await expectNoAxeViolations(cook, 'join a household');
    await cook.getByRole('button', { name: 'Join' }).click();
    await expect(cook.getByRole('heading', { level: 1, name: household })).toBeVisible();
    await cook.getByRole('link', { name }).click();
    await expect(cook.getByRole('heading', { level: 1, name })).toBeVisible();
  });

  await test.step('revoked: gone for the member', async () => {
    await page.getByRole('switch', { name: `Share with ${household}` }).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Share' }).click();
    const toggle = page.getByRole('switch', { name: `Share with ${household}` });
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    expect((await cook.request.get(`/api/recipes/${id}`)).status()).toBe(404);
  });
  await context.close();
});
