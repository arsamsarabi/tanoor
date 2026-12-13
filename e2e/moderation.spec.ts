import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. Each run makes
// its own uniquely named recipes, so it can run again on that stack.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const photo = fileURLToPath(new URL('./fixtures/soup.jpg', import.meta.url));

// Better Auth allows three sign-ins per ten seconds from one address, and the specs before this one have just
// made several, so a refused attempt waits the window out and tries again.
const RATE_WINDOW_MS = 11_000;

async function signIn(page: Page, email = admin.email, password = admin.password): Promise<void> {
  const account = page.getByRole('button', { name: 'Your account' });
  await page.goto('/sign-in');
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    if (
      await expect(account)
        .toBeVisible({ timeout: 6000 })
        .then(
          () => true,
          () => false,
        )
    )
      return;
    await page.waitForTimeout(RATE_WINDOW_MS);
  }
  await expect(account).toBeVisible();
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
              quantity: { value: 1 },
              unitText: 'cup',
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

const origin = process.env.BASE_URL ?? 'http://localhost:3000';
const bea = { name: 'Bea', password: 'correct horse battery' };

test('@moderation measurements, report, review, hide and lock sign-ups', async ({ page, browser }) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const name = `Reportable ${stamp}`;
  const email = `bea-${stamp}@example.com`;
  await signIn(page);
  const id = await makeRecipe(page, name, 'public');
  // Reports on, sign-ups open (the admin onboarded this stack as it likes), so the second cook can be made.
  expect(
    (
      await page.request.patch('/api/admin/instance', { data: { reportButton: true, defaultMeasurement: 'metric' } })
    ).ok(),
  ).toBe(true);
  const made = await page.request.post('/api/auth/admin/create-user', {
    headers: { origin },
    data: { email, password: bea.password, name: bea.name, role: 'user' },
  });
  expect(made.ok()).toBe(true);

  await test.step('amounts follow the instance default, marked as approximate', async () => {
    await page.goto(`/recipes/${id}`);
    const line = page.getByRole('region', { name: 'Ingredients' }).getByRole('listitem').first();
    await expect(line).toContainText('240 ml');
    await expect(line).toContainText('Written as 1 cup');
  });

  const cook = await browser.newContext();
  const bobPage = await cook.newPage();
  await test.step('another cook reports it', async () => {
    await signIn(bobPage, email, bea.password);
    await bobPage.goto(`/recipes/${id}`);
    await bobPage.getByRole('button', { name: 'More actions' }).click();
    await bobPage.getByRole('menuitem', { name: 'Report' }).click();
    const sheet = bobPage.getByRole('dialog');
    await sheet.getByRole('radio', { name: 'Spam or advertising' }).click();
    await sheet.getByLabel(/Anything else/).fill('Selling things');
    await expectNoAxeViolations(bobPage, 'report sheet');
    await sheet.getByRole('button', { name: 'Send report' }).click();
    await expect(sheet.getByText('Thanks. An admin will take a look.')).toBeVisible();
  });

  await test.step('the admin sees it in the queue, and only the admin', async () => {
    expect((await bobPage.request.get('/api/admin/moderation')).status()).toBe(403);
    await page.goto('/admin/moderation');
    await expect(page.getByRole('heading', { level: 1, name: 'Moderation' })).toBeVisible();
    const item = page.getByRole('listitem').filter({ hasText: name });
    await expect(item).toContainText('Selling things');
    await expectNoAxeViolations(page, 'moderation queue');
  });

  await test.step('hiding takes it away from everyone else, showing it again brings it back', async () => {
    const item = page.getByRole('listitem').filter({ hasText: name });
    await item.getByRole('button', { name: 'Hide' }).click();
    await expect(item.getByRole('button', { name: 'Show again' })).toBeVisible();
    await bobPage.goto(`/recipes/${id}`);
    await expect(bobPage.getByText("This recipe doesn't exist, or it isn't shared with you.")).toBeVisible({
      // The recipe query retries a 404 a few times before it gives up.
      timeout: 20_000,
    });
    await item.getByRole('button', { name: 'Show again' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveCount(0);
    await bobPage.goto(`/recipes/${id}`);
    await expect(bobPage.getByRole('heading', { level: 1, name })).toBeVisible();
  });

  await test.step('locking sign-ups turns self sign-ups away', async () => {
    await page.goto('/admin/instance');
    await expect(page.getByRole('heading', { name: 'Usage' })).toBeVisible();
    await expectNoAxeViolations(page, 'instance settings with usage');
    const lock = page.getByRole('button', { name: 'Lock sign-ups' });
    if (await lock.isVisible()) await lock.click();
    await expect(lock).toHaveCount(0);
    const late = await page.request.post('/api/auth/sign-up/email', {
      headers: { origin },
      data: { email: `late-${stamp}@example.com`, password: bea.password, name: 'Late' },
    });
    expect(late.status()).toBe(400);
  });
  await cook.close();
});
