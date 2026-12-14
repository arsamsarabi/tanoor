import { devices, expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. Each run plans
// uniquely named meals and removes them, so it can run again on that stack.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
/** Better Auth allows three sign-ins per ten seconds from one address. */
const RATE_WINDOW_MS = 11_000;

// A phone first: this is used in a kitchen.
test.use({ viewport: devices['Pixel 7'].viewport, hasTouch: true });

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  for (let attempt = 1; ; attempt++) {
    const answered = page.waitForResponse((r) => r.url().includes('/api/auth/sign-in/email'));
    await page.getByRole('button', { name: 'Sign in' }).click();
    if ((await answered).status() !== 429 || attempt === 3) break;
    await page.waitForTimeout(RATE_WINDOW_MS);
  }
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('@planner plan a meal, change it, see the month, plan from a recipe and remove', async ({ page, context }) => {
  test.setTimeout(240_000);
  const name = `Leftovers ${Date.now()}`;
  await signIn(page);
  const sheet = page.getByRole('dialog');
  const edit = page.getByRole('button', { name: `Edit ${name}` });

  await test.step('the dock leads to the week', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Planner' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Meal planner' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(7);
    await expectNoAxeViolations(page, 'the planner week');
  });

  await test.step('adds a meal written as text, and it survives a reload', async () => {
    await page.getByRole('button', { name: 'Add meal', exact: true }).click();
    await sheet.getByRole('textbox', { name: 'Recipe or meal' }).fill(name);
    await expectNoAxeViolations(page, 'add a meal');
    await page.screenshot({ path: 'test-results/planner-add.png', animations: 'disabled' });
    await sheet.getByRole('button', { name: 'Add to plan' }).click();
    await expect(edit).toBeVisible();
    await page.reload();
    await expect(edit).toBeVisible();
    await page.screenshot({ path: 'test-results/planner-week-phone.png', fullPage: true });
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: 'test-results/planner-week-wide.png', fullPage: true });
    await page.setViewportSize(devices['Pixel 7'].viewport);
  });

  await test.step('changes the meal of the day', async () => {
    await edit.click();
    await sheet.getByRole('radio', { name: 'Lunch' }).click();
    await expect(sheet.getByLabel('Time')).toHaveValue('12:30');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByText('Lunch · 12:30')).toBeVisible();
  });

  await test.step('the month counts it', async () => {
    await page.getByRole('link', { name: 'Month' }).click();
    await expect(page.getByRole('link', { name: /today, [1-9]/ })).toBeVisible();
    await expectNoAxeViolations(page, 'the planner month');
    await page.screenshot({ path: 'test-results/planner-month-phone.png', fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: 'test-results/planner-month-wide.png', fullPage: true });
    await page.setViewportSize(devices['Pixel 7'].viewport);
    await page.getByRole('link', { name: /today, [1-9]/ }).click();
    await expect(edit).toBeVisible();
  });

  await test.step('meal times: a new one can be offered', async () => {
    await page.getByRole('button', { name: 'Meal times' }).click();
    await expect(sheet.getByRole('switch', { name: 'Plan Snack' })).toBeVisible();
    await expectNoAxeViolations(page, 'meal times');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  });

  const recipeName = `Planner soup ${Date.now()}`;
  const made = await page.request.post('/api/recipes', {
    data: {
      name: recipeName,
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
  expect(made.status()).toBe(201);
  const recipeId = ((await made.json()) as { id: string }).id;

  await test.step('plans a recipe from its page, then opens it from the plan', async () => {
    await page.goto(`/recipes/${recipeId}`);
    await page.getByRole('button', { name: 'More', exact: false }).click();
    await page.getByRole('menuitem', { name: 'Add to meal plan' }).click();
    await sheet.getByRole('button', { name: 'Add to plan' }).click();
    await expect(page.getByText(/Added to your plan for/)).toBeVisible();
    await page.goto('/planner');
    await page.getByRole('button', { name: `Edit ${recipeName}` }).click();
    await sheet.getByRole('link', { name: `Recipe: ${recipeName}` }).click();
    await expect(page.getByRole('heading', { level: 1, name: recipeName })).toBeVisible();
  });

  await test.step('offline it stays readable and cannot be changed', async () => {
    await page.goBack();
    await expect(edit).toBeVisible();
    await context.setOffline(true);
    await expect(edit).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Add meal', exact: true })).toBeDisabled();
    await context.setOffline(false);
  });

  await test.step('removes both', async () => {
    for (const meal of [name, recipeName]) {
      await page.getByRole('button', { name: `Edit ${meal}` }).click();
      await sheet.getByRole('button', { name: 'Remove from plan' }).click();
      await expect(page.getByRole('button', { name: `Edit ${meal}` })).toHaveCount(0);
    }
    expect((await page.request.delete(`/api/recipes/${recipeId}`)).status()).toBe(204);
  });
});
