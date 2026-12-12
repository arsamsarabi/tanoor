import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

const id = (): string => crypto.randomUUID();

test('@cooking a phone cook: open Cook, step through, time a step, scale, tick, keep a note, reload', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const name = `Cooking soup ${Date.now()}`;
  await signIn(page);
  const made = await page.request.post('/api/recipes', {
    data: {
      name,
      description: null,
      image: null,
      gallery: [],
      recipeIngredient: [
        {
          name: null,
          items: [
            {
              id: id(),
              name: 'red lentils',
              quantity: { value: 1.5 },
              unitText: 'cups',
              preparation: null,
              optional: false,
              alternatives: [],
            },
          ],
        },
      ],
      recipeInstructions: [
        {
          name: null,
          itemListElement: [
            { id: id(), text: 'Rinse the lentils.', image: null },
            { id: id(), text: 'Simmer for 10 minutes.', image: null },
          ],
        },
      ],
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

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/recipes/${recipeId}`);
  await page.getByRole('link', { name: 'Cook' }).click();
  await expect(page).toHaveURL(new RegExp(`/recipes/${recipeId}/cook`));

  await test.step('full screen: no header or dock, step 1 in large type', async () => {
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Back to recipe' })).toBeVisible();
    await expect(page.getByText('Rinse the lentils.')).toBeVisible();
    await expect(page.getByText('Step 1 of 2')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Previous step' })).toBeDisabled();
    await expectNoAxeViolations(page, 'cooking step 1');
  });

  await test.step('next step, a timer from the step, and the countdown', async () => {
    await page.getByRole('link', { name: 'Next step' }).click();
    await expect(page).toHaveURL(/step=2/);
    await expect(page.getByText('Simmer for 10 minutes.')).toBeVisible();
    await page.getByRole('button', { name: 'Start 10 minutes timer' }).click();
    await expect(page.getByRole('timer')).toContainText(/^(10:00|9:5\d)$/);
    await expectNoAxeViolations(page, 'cooking with a timer');
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.getByText('Paused · 10 min')).toBeVisible();
  });

  await test.step('scale and tick ingredients', async () => {
    await page.getByRole('button', { name: 'Ingredients' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Scale up' }).click();
    await expect(sheet.getByText('5 servings')).toBeVisible();
    await expect(sheet.getByText(/1 7\/8 cups/)).toBeVisible();
    await sheet.getByRole('checkbox', { name: /red lentils/ }).check();
    await expectNoAxeViolations(page, 'cooking ingredients');
    await page.keyboard.press('Escape');
  });

  await test.step('a note saves and is there after a reload; the timer and scale survive too', async () => {
    await page.getByRole('button', { name: 'Notes' }).click();
    const note = page.getByRole('textbox', { name: 'Your notes on this recipe' });
    await note.fill('Needs more lemon.');
    await note.blur();
    await expect(page.getByText('Saved')).toBeVisible();
    await expectNoAxeViolations(page, 'cooking notes');
    await page.reload();
    await expect(page.getByRole('timer')).toBeVisible();
    await page.getByRole('button', { name: 'Notes' }).click();
    await expect(page.getByRole('textbox', { name: 'Your notes on this recipe' })).toHaveValue('Needs more lemon.');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Ingredients' }).click();
    await expect(page.getByRole('dialog').getByText('5 servings')).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('checkbox', { name: /red lentils/ })).toBeChecked();
  });

  await test.step('the note is private to its author and not in the recipe', async () => {
    expect(await (await page.request.get(`/api/recipes/${recipeId}`)).json()).toMatchObject({
      version: 1,
      notes: null,
    });
  });

  await test.step('a wide screen shows the ingredients beside the step', async () => {
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByRole('complementary', { name: 'Ingredients' })).toBeVisible();
    await expectNoAxeViolations(page, 'cooking wide');
    await page.getByRole('link', { name: 'Finish' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  });
});
