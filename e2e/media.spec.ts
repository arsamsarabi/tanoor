import { fileURLToPath } from 'node:url';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack (API and worker), as the admin that spec created.
// It can run again on that stack: each run makes its own uniquely named recipe.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const photo = fileURLToPath(new URL('./fixtures/soup.jpg', import.meta.url));

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

/** Picks the fixture photo in `scope`'s file chooser, keeps the 4:3 crop, and waits for the worker's sizes. */
async function addPhoto(page: Page, scope: Locator, check?: string): Promise<void> {
  await scope.locator('input[type="file"]').last().setInputFiles(photo);
  const crop = page.getByRole('dialog', { name: 'Crop the photo' });
  await expect(crop.getByRole('radio', { name: '4:3' })).toBeChecked();
  if (check) await expectNoAxeViolations(page, check);
  await crop.getByRole('button', { name: 'Use photo' }).click();
  await expect(crop).toBeHidden();
  await expect(scope.getByText('Preparing the photo…')).toHaveCount(0, { timeout: 30_000 });
}

/** The image has loaded real pixels (not a broken or fallback image). */
const loaded = (img: Locator): Promise<boolean> =>
  img.evaluate((el) => el instanceof HTMLImageElement && el.complete && el.naturalWidth > 0);

test('@media cover, step and gallery photos: upload, crop, show, share, and hide again', async ({ page, browser }) => {
  // Axe runs in ten palettes at each of its checkpoints, so the journey needs more than the default 30 s.
  test.setTimeout(180_000);
  const name = `Photo soup ${Date.now()}`;
  await signIn(page);

  const recipeId = await test.step('a recipe to add photos to', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'New' }).click();
    await page.getByLabel('Recipe name').fill(name);
    await page.getByRole('tab', { name: 'Method' }).click();
    await page.getByRole('textbox', { name: 'Step 1' }).fill('Simmer until thick.');
    await page.getByRole('button', { name: 'Save recipe' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    return page.url().split('/').pop() ?? '';
  });

  await test.step('add a cover, a step photo and a gallery photo in the editor', async () => {
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByRole('tab', { name: 'Photos' }).click();
    const photos = page.getByRole('tabpanel', { name: 'Photos' });
    await expectNoAxeViolations(page, 'editor photos');
    await addPhoto(page, photos.locator('section').first(), 'crop sheet');
    await expect(photos.getByRole('img', { name })).toBeVisible();
    await addPhoto(page, photos.locator('section').last());
    await expect(photos.getByRole('button', { name: 'Remove photo 1' })).toBeVisible();
    await expectNoAxeViolations(page, 'editor photos with photos');

    await page.getByRole('tab', { name: 'Method' }).click();
    const method = page.getByRole('tabpanel', { name: 'Method' });
    await addPhoto(page, method);
    await expect(method.getByRole('img', { name: 'Photo for step 1' })).toBeVisible();

    await page.getByRole('button', { name: 'Save recipe' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  });

  await test.step('the recipe page shows them', async () => {
    const cover = page.getByRole('img', { name }).first();
    await expect(cover).toBeVisible();
    expect(await loaded(cover)).toBe(true);
    expect(await loaded(page.getByRole('img', { name: `Step 1 of ${name}` }))).toBe(true);
    const gallery = page.getByRole('region', { name: 'More photos' });
    expect(await loaded(gallery.getByRole('img'))).toBe(true);
    await expectNoAxeViolations(page, 'recipe page with photos');
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'recipe page').toBeLessThanOrEqual(375);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await test.step('the library card shows the cover', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Library' }).click();
    const card = page.getByRole('link', { name });
    await expect.poll(() => loaded(card.locator('img'))).toBe(true);
    await card.click();
  });

  const url = await test.step('share as Unlisted and copy the link', async () => {
    await page.getByRole('button', { name: 'Share' }).click();
    const sheet = page.getByRole('dialog');
    // The choice shows once the server has it, so click, then wait for the checked state.
    await sheet.getByRole('radio', { name: 'Unlisted' }).click();
    await expect(sheet.getByRole('radio', { name: 'Unlisted' })).toBeChecked();
    await expect(sheet.getByText('Saved.')).toBeVisible();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await sheet.getByRole('button', { name: 'Copy link' }).click();
    await expect(sheet.getByText('Link copied.')).toBeVisible();
    await expectNoAxeViolations(page, 'share sheet with a link');
    await page.keyboard.press('Escape');
    return `/recipes/${recipeId}`;
  });

  const coverSrc = (await page.getByRole('img', { name }).first().getAttribute('src')) ?? '';

  await test.step('signed out, the shared link shows the photos', async () => {
    const visitor = await browser.newPage({ baseURL: page.url() });
    await visitor.goto(url);
    const cover = visitor.getByRole('img', { name }).first();
    await expect(cover).toBeVisible();
    expect(await loaded(cover)).toBe(true);
    await visitor.close();
  });

  await test.step('Private again: the photo is 404 signed out, and still the owner’s', async () => {
    await page.getByRole('button', { name: 'Share' }).click();
    await page.getByRole('dialog').getByRole('radio', { name: 'Private' }).click();
    await expect(page.getByRole('dialog').getByRole('radio', { name: 'Private' })).toBeChecked();
    await expect(page.getByRole('dialog').getByText('Saved.')).toBeVisible();
    const visitor = await browser.newContext({ baseURL: page.url() });
    expect((await visitor.request.get(coverSrc)).status()).toBe(404);
    await visitor.close();
    expect((await page.request.get(coverSrc)).status()).toBe(200);
  });
});
