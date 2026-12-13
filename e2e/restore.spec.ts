import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };

// Better Auth allows 3 sign-ins per 10 s from one address, and earlier specs sign in just before this one.
const RATE_WINDOW_MS = 11_000;

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  const submit = async (): Promise<number> => {
    const answered = page.waitForResponse((r) => r.url().includes('/api/auth/sign-in/email'));
    await page.getByRole('button', { name: 'Sign in' }).click();
    return (await answered).status();
  };
  if ((await submit()) === 429) {
    await page.waitForTimeout(RATE_WINDOW_MS);
    await submit();
  }
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

test('@restore an old version comes back as a new one, and history keeps the rest', async ({ page }) => {
  // Axe runs in every palette.
  test.setTimeout(90_000);
  const name = `Barley broth ${Date.now()}`;
  const renamed = `Smoked ${name}`;
  await signIn(page);

  const body = {
    name,
    description: null,
    image: null,
    gallery: [],
    recipeIngredient: [],
    recipeInstructions: [
      { name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Simmer the barley.', image: null }] },
    ],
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
  };
  const created = await page.request.post('/api/recipes', { data: body });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const edited = await page.request.put(`/api/recipes/${id}`, { data: { ...body, name: renamed, version: 1 } });
  expect(edited.status()).toBe(200);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/recipes/${id}/history/2`);
  await expect(page.getByRole('article').getByText(renamed, { exact: true })).toBeVisible();
  // Version 2 is the recipe as it is now: nothing to restore.
  await expect(page.getByRole('button', { name: 'Restore this version' })).toHaveCount(0);

  await page.goto(`/recipes/${id}/history/1`);
  const restore = page.getByRole('button', { name: 'Restore this version' });
  await expect(restore).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await expectNoAxeViolations(page, 'version with Restore');
  await restore.click();

  await expect(page).toHaveURL(new RegExp(`/recipes/${id}$`));
  await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
  await expect(page.getByText('Restored version 1.')).toBeVisible();

  await page.goto(`/recipes/${id}/history`);
  await expect(page.getByRole('link', { name: /^Version \d$/ })).toHaveText(['Version 3', 'Version 2', 'Version 1']);
});
