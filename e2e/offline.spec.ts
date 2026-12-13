import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. The service worker
// exists only in the production build, which is what the compose stack serves.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const photo = fileURLToPath(new URL('./fixtures/soup.jpg', import.meta.url));

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

test('the manifest is linked once and the worker controls the page @offline', async ({ page, request }) => {
  const manifest = await request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({ display: 'standalone', scope: '/', start_url: '/' });
  expect((await request.get('/sw.js')).headers()['cache-control']).toBe('no-cache');
  await page.goto('/styleguide');
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
});

test('@offline keep a recipe offline, read and cook it with no network, and sign-out removes it', async ({
  page,
  context,
}) => {
  test.setTimeout(240_000);
  const name = `Offline soup ${Date.now()}`;
  await signIn(page);

  const recipeId = await test.step('a recipe with a cover photo', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'New' }).click();
    await page.getByLabel('Recipe name').fill(name);
    await page.getByRole('tab', { name: 'Method' }).click();
    await page.getByRole('textbox', { name: 'Step 1' }).fill('Simmer until thick.');
    await page.getByRole('button', { name: 'Save recipe' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    const id = page.url().split('/').pop() ?? '';
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByRole('tab', { name: 'Photos' }).click();
    const cover = page.getByRole('tabpanel', { name: 'Photos' }).locator('section').first();
    await cover.locator('input[type="file"]').last().setInputFiles(photo);
    const crop = page.getByRole('dialog', { name: 'Crop the photo' });
    await crop.getByRole('button', { name: 'Use photo' }).click();
    await expect(cover.getByText('Preparing the photo…')).toHaveCount(0, { timeout: 30_000 });
    await page.getByRole('button', { name: 'Save recipe' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    return id;
  });

  await test.step('write a cooking note online', async () => {
    await page.goto(`/recipes/${recipeId}/cook`);
    await page.getByRole('button', { name: 'Notes' }).click();
    await page.getByLabel('Your notes on this recipe').fill('Less salt next time');
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
  });

  await test.step('Keep offline, then let the worker take control', async () => {
    await page.goto(`/recipes/${recipeId}`);
    await page.getByRole('button', { name: 'More actions' }).click();
    const keep = page.getByRole('menuitemcheckbox', { name: 'Keep offline' });
    await expect(keep).toBeEnabled();
    await keep.click();
    // A click on the trigger while the menu is still fading out closes it again.
    await expect(page.getByRole('menu')).toHaveCount(0);
    await page.getByRole('button', { name: 'More actions' }).click();
    await expect(keep).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    await page.evaluate(() => navigator.serviceWorker.ready);
    // A page loaded before the worker existed is not controlled until it reloads.
    await page.reload();
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    // The page cached the cover's two sizes.
    await expect
      .poll(() => page.evaluate(async () => (await (await caches.open('tanoor-media-v1')).keys()).length))
      .toBeGreaterThanOrEqual(2);
  });

  await test.step('the saved page passes axe, online', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Library' }).click();
    const tab = page.getByRole('navigation', { name: 'Library sections' }).getByRole('link', { name: 'Offline' });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name })).toBeVisible();
    await expectNoAxeViolations(page, 'saved on this device');
  });

  await test.step('offline: the recipe opens from the device, read-only', async () => {
    await context.setOffline(true);
    await page.goto(`/recipes/${recipeId}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: "You're offline" })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit' })).toBeDisabled();
    await expect(page.getByText('Editing, sharing and deleting need a connection.')).toBeVisible();
    const cover = page.getByRole('img', { name }).first();
    await expect(cover).toBeVisible();
    expect(await cover.evaluate((el) => el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0)).toBe(
      true,
    );
    await expectNoAxeViolations(page, 'the recipe offline');
  });

  await test.step('offline: cooking mode and the note', async () => {
    await page.goto(`/recipes/${recipeId}/cook`);
    await expect(page.getByText('Simmer until thick.')).toBeVisible();
    await page.getByRole('button', { name: 'Notes' }).click();
    const note = page.getByLabel('Your notes on this recipe');
    await expect(note).toHaveValue('Less salt next time');
    await expect(note).toHaveJSProperty('readOnly', true);
    await page.keyboard.press('Escape');
  });

  await test.step('offline: edit screens say they need a connection; the saved page still lists it', async () => {
    await page.goto('/recipes/new');
    await expect(page.getByRole('heading', { level: 1, name: 'This needs a connection' })).toBeVisible();
    await page.goto('/offline');
    await expect(page.getByRole('link', { name })).toBeVisible();
    await expectNoAxeViolations(page, 'saved on this device, offline');
  });

  await test.step('sign out online wipes the device; offline again, nothing is readable', async () => {
    await context.setOffline(false);
    await page.goto(`/recipes/${recipeId}`);
    await page.getByRole('button', { name: 'Your account' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByRole('button', { name: 'Your account' })).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'tanoor-offline')))
      .toBe(false);
    expect(await page.evaluate(async () => (await caches.keys()).includes('tanoor-media-v1'))).toBe(false);
    await context.setOffline(true);
    await page.goto(`/recipes/${recipeId}`);
    await expect(page.getByText("Couldn't load this recipe.")).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name })).toHaveCount(0);
    await context.setOffline(false);
  });
});
