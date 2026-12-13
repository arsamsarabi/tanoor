import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. Each run makes
// its own uniquely named recipes, so it can run again on that stack.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const photo = fileURLToPath(new URL('./fixtures/soup.jpg', import.meta.url));

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

/** Makes a recipe with a cover through the API, as the signed-in browser, and sets its visibility. */
async function makeRecipe(page: Page, name: string, visibility: 'private' | 'unlisted' | 'public'): Promise<string> {
  const upload = await page.request.post('/api/media', {
    multipart: {
      file: { name: 'soup.jpg', mimeType: 'image/jpeg', buffer: (await import('node:fs')).readFileSync(photo) },
    },
  });
  expect(upload.ok()).toBe(true);
  const { id: image } = (await upload.json()) as { id: string };
  const created = await page.request.post('/api/recipes', {
    data: {
      name,
      description: null,
      image,
      gallery: [],
      recipeIngredient: [
        {
          name: null,
          items: [
            {
              id: crypto.randomUUID(),
              name: 'red lentils',
              quantity: null,
              unitText: null,
              preparation: null,
              optional: false,
              alternatives: [],
            },
          ],
        },
      ],
      recipeInstructions: [
        { name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Simmer.', image: null }] },
      ],
      recipeYield: null,
      prepTime: 'PT10M',
      cookTime: 'PT20M',
      totalTime: null,
      recipeCuisine: 'Turkish',
      suitableForDiet: ['VeganDiet'],
      allergens: [],
      difficulty: 'easy',
      notes: null,
      citation: null,
      additionalProperty: [],
    },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  if (visibility !== 'private') {
    expect((await page.request.put(`/api/recipes/${id}/visibility`, { data: { visibility } })).ok()).toBe(true);
  }
  return id;
}

test('@organisation Explore lists only Public recipes; favourite, filter, sort, organise and collect', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const pub = `Lentil public ${stamp}`;
  const hidden = [`Lentil unlisted ${stamp}`, `Lentil private ${stamp}`];
  await signIn(page);
  await makeRecipe(page, pub, 'public');
  await makeRecipe(page, hidden[0] as string, 'unlisted');
  await makeRecipe(page, hidden[1] as string, 'private');
  const dock = page.getByRole('navigation', { name: 'Main' });

  await test.step('Explore is the landing page and lists Public recipes only', async () => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Explore' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search recipes' }).fill(`Lentil ${stamp}`);
    await expect(page.getByRole('link', { name: pub })).toBeVisible();
    for (const name of hidden) await expect(page.getByRole('link', { name })).toHaveCount(0);
    await expectNoAxeViolations(page, 'explore');
  });

  await test.step('sorts and filters', async () => {
    await page.getByRole('combobox', { name: 'Sort by' }).click();
    await page.getByRole('option', { name: 'Most favourited' }).click();
    await expect(page).toHaveURL(/sort=favourited/);
    await expect(page.getByRole('link', { name: pub })).toBeVisible();
    await page.getByRole('button', { name: /^Filters/ }).click();
    await expectNoAxeViolations(page, 'explore filters');
    await page.keyboard.press('Escape');
  });

  await test.step('favourite from the card', async () => {
    const heart = page.getByRole('button', { name: 'Add to favourites' }).first();
    await heart.click();
    await expect(page.getByRole('button', { name: 'Remove from favourites' }).first()).toBeVisible();
  });

  await test.step('organise: a collection from the recipe page', async () => {
    await page.getByRole('link', { name: pub }).click();
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Organise' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByLabel('New collection').fill(`Weeknights ${stamp}`);
    await sheet.getByRole('button', { name: 'Add collection' }).click();
    await expect(sheet.getByRole('checkbox', { name: `Weeknights ${stamp}` })).toBeChecked();
    await expectNoAxeViolations(page, 'organise sheet');
    await page.keyboard.press('Escape');
  });

  await test.step('the collection holds the recipe', async () => {
    await dock.getByRole('link', { name: 'Library' }).click();
    await page.getByRole('navigation', { name: 'Library sections' }).getByRole('link', { name: 'Collections' }).click();
    await page.getByRole('link', { name: `Weeknights ${stamp}` }).click();
    await expect(page.getByRole('link', { name: pub })).toBeVisible();
    await expectNoAxeViolations(page, 'collection');
  });

  await test.step('the library searches all of my recipes', async () => {
    await dock.getByRole('link', { name: 'Library' }).click();
    await page.getByRole('searchbox', { name: 'Search recipes' }).fill(`Lentil ${stamp}`);
    for (const name of [pub, ...hidden]) await expect(page.getByRole('link', { name })).toBeVisible();
    await expectNoAxeViolations(page, 'library search');
  });
});

test('@organisation a visitor is sent to sign-in while Explore is closed to visitors', async ({ page, request }) => {
  // The onboarding spec makes a "Family and friends" instance, where Explore is closed to visitors.
  expect((await request.get('/api/explore')).status()).toBe(401);
  await page.goto('/');
  await expect(page).toHaveURL(/\/sign-in$/);
});
