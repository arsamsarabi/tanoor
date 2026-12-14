import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };

// Better Auth allows three sign-ins per ten seconds from one address, and earlier specs share it.
const RATE_WINDOW_MS = 11_000;

async function signIn(page: Page): Promise<void> {
  const account = page.getByRole('button', { name: 'Your account' });
  await page.goto('/sign-in');
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByLabel('Email').fill(admin.email);
    await page.getByLabel('Password').fill(admin.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    const signedIn = await expect(account)
      .toBeVisible({ timeout: 6000 })
      .then(
        () => true,
        () => false,
      );
    if (signedIn) return;
    await page.waitForTimeout(RATE_WINDOW_MS);
  }
  await expect(account).toBeVisible();
}

async function choose(page: Page, label: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test('@converter from the nav, a recipe and cooking mode, and with no network', async ({ page, context }) => {
  test.setTimeout(180_000);
  await signIn(page);

  await test.step('the account menu leads to it; a universal conversion has no warning', async () => {
    await page.getByRole('button', { name: 'Your account' }).click();
    await page.getByRole('menuitem', { name: 'Converter' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Kitchen converter' })).toBeVisible();
    await page.getByLabel('Amount').fill('8');
    await expect(page.locator('output')).toContainText('226.8 g');
    await expect(page.getByRole('note')).toHaveCount(0);
    await expectNoAxeViolations(page, 'the converter');
  });

  await test.step('by ingredient: marked approximate, with a warning', async () => {
    await choose(page, 'What to convert', 'Volume: spoons and cups');
    await choose(page, 'What to convert', 'Weight and volume, by ingredient');
    await expect(page.getByRole('note')).toContainText('These are estimates');
    await expect(page.locator('output')).toContainText('125 g');
    await expect(page.locator('output')).toContainText('Approximate');
    await expectNoAxeViolations(page, 'the converter by ingredient');
  });

  const line = (name: string, value: number, unitText: string) => ({
    id: crypto.randomUUID(),
    name,
    quantity: { value },
    unitText,
    preparation: null,
    optional: false,
    alternatives: [],
  });
  const made = await page.request.post('/api/recipes', {
    data: {
      name: `Converter soup ${Date.now()}`,
      description: null,
      image: null,
      gallery: [],
      recipeIngredient: [{ name: null, items: [line('plain flour', 1.5, 'cups')] }],
      recipeInstructions: [{ name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Stir.', image: null }] }],
      recipeYield: { value: 4, unitText: 'servings' },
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
  expect(made.status()).toBe(201);
  const recipeId = ((await made.json()) as { id: string }).id;
  const sheet = page.getByRole('dialog', { name: 'Kitchen converter' });

  await test.step('beside the recipe, filled from a line', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/recipes/${recipeId}`);
    await page.getByRole('button', { name: 'Converter' }).click();
    await choose(page, 'From this recipe', '1½ cups plain flour');
    await expect(sheet.locator('output')).toContainText('354.88 ml');
    await choose(page, 'What to convert', 'Weight and volume, by ingredient');
    await expect(sheet.locator('output')).toContainText('188 g');
    // At phone width no chosen name is cut off: the unit's symbol is at its end.
    const clipped = await sheet
      .locator('[data-slot="select-value"]')
      .evaluateAll((all) =>
        all
          .filter((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)
          .map((el) => el.textContent),
      );
    expect(clipped).toEqual([]);
    await page.screenshot({ path: 'test-results/converter-sheet-375.png' });
    await expectNoAxeViolations(page, 'the converter sheet');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  });

  await test.step('while cooking, at the scale being cooked', async () => {
    await page.goto(`/recipes/${recipeId}/cook`);
    await page.getByRole('button', { name: 'Ingredients' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Scale up' }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Converter' }).click();
    await choose(page, 'From this recipe', '1 7/8 cups plain flour');
    await expect(sheet.locator('output')).toContainText('443.6 ml');
    await page.keyboard.press('Escape');
  });

  await test.step('with no network it still opens and converts', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    // A page loaded before the worker existed is not controlled until it reloads.
    await page.goto('/convert');
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await page.getByLabel('Amount').fill('2');
    await expect(page.locator('output').filter({ hasText: '56.7 g' })).toBeVisible();
    await context.setOffline(false);
  });
});
