import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack (API and worker), as the admin that spec created.
// It can run again on that stack: each run makes its own uniquely named recipe.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
// Better Auth allows three sign-ins per ten seconds from one address, and the specs before this one use them.
const RATE_WINDOW_MS = 11_000;

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  for (let attempt = 1; ; attempt++) {
    const answered = page.waitForResponse((r) => r.url().endsWith('/api/auth/sign-in/email'));
    await page.getByRole('button', { name: 'Sign in' }).click();
    if ((await answered).status() !== 429 || attempt === 3) break;
    await page.waitForTimeout(RATE_WINDOW_MS);
  }
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

test('@visibility share without a cover, open the link signed out, make it Private again', async ({
  page,
  browser,
}) => {
  // Axe runs in ten palettes at each checkpoint, so the journey needs more than the default 30 s.
  test.setTimeout(150_000);
  const name = `Shared soup ${Date.now()}`;
  await signIn(page);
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
  const url = `/recipes/${id}`;
  const sheet = page.getByRole('dialog');

  await test.step('a recipe without a cover is shared as Unlisted', async () => {
    await page.goto(url);
    await page.getByRole('button', { name: 'Share' }).click();
    await expectNoAxeViolations(page, 'share sheet without a cover');
    await sheet.getByRole('radio', { name: 'Unlisted' }).click();
    await expect(sheet.getByRole('radio', { name: 'Unlisted' })).toBeChecked();
    await expect(sheet.getByRole('textbox', { name: 'Link to this recipe' })).toHaveValue(new RegExp(`${url}$`));
    await page.keyboard.press('Escape');
  });

  await test.step('it is not in Explore; signed out, the link opens and asks not to be indexed', async () => {
    const explore = await page.request.get(`/api/explore?q=${encodeURIComponent(name)}`);
    expect(explore.status()).toBe(200);
    expect(await explore.text()).not.toContain(id);
    const context = await browser.newContext({ baseURL: page.url() });
    expect(await (await context.request.get(url)).text()).toContain('<meta name="robots" content="noindex">');
    const visitor = await context.newPage();
    await visitor.goto(url);
    await expect(visitor.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(visitor.getByRole('button', { name: 'Share' })).toHaveCount(0);
    await context.close();
  });

  await test.step('Private again: the link is 404 signed out', async () => {
    await page.goto(url);
    await page.getByRole('button', { name: 'Share' }).click();
    await sheet.getByRole('radio', { name: 'Private' }).click();
    await expect(sheet.getByRole('radio', { name: 'Private' })).toBeChecked();
    const context = await browser.newContext({ baseURL: page.url() });
    expect((await context.request.get(`/api/recipes/${id}`)).status()).toBe(404);
    await context.close();
  });
});
