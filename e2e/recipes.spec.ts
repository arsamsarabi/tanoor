import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created.
// It can run again on that stack: each run makes its own uniquely named recipe.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

test('@recipes a phone journey from the library to a saved recipe, then edit, history, share, remix, preferences, a phone and right to left', async ({
  page,
  request,
}) => {
  // Axe runs in four palettes at every checkpoint, so the journey needs more than the default 30 s.
  test.setTimeout(180_000);
  const name = `Lentil soup ${Date.now()}`;
  const renamed = `Red ${name}`;
  await signIn(page);

  const dock = page.getByRole('navigation', { name: 'Main' });
  await test.step('library', async () => {
    // The first-recipe journey runs on a phone: library, the dock's New, the editor, Preview, Save.
    await page.setViewportSize({ width: 375, height: 812 });
    // Signing in lands on Explore; the dock's Library is one tap away and marks the current page.
    await dock.getByRole('link', { name: 'Library' }).click();
    await expect(dock.getByRole('link', { name: 'Library' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
    await expectNoAxeViolations(page, 'library');
  });

  const recipeId = await test.step('create', async () => {
    await dock.getByRole('link', { name: 'New' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'New recipe' })).toBeVisible();
    await page.getByLabel('Recipe name').fill(name);
    await page.getByLabel('Makes').fill('4');
    await page.getByLabel('Of what').fill('servings');
    await page.getByLabel('Prep time (minutes)').fill('10');
    await page.getByLabel('Cook time (minutes)').fill('30');
    // Hidden tabs are out of axe's reach, so each tab is checked while it is open.
    await expectNoAxeViolations(page, 'editor basics');
    await page.getByRole('tab', { name: 'Ingredients' }).click();
    await page.getByLabel('Amount, ingredient 1').fill('1 1/2');
    await page.getByLabel('Unit, ingredient 1').fill('cups');
    await page.getByLabel('Name, ingredient 1').fill('red lentils');
    await expectNoAxeViolations(page, 'editor ingredients');
    await page.getByRole('tab', { name: 'Method' }).click();
    await page.getByRole('textbox', { name: 'Step 1' }).fill('Simmer the lentils until soft.');
    await expectNoAxeViolations(page, 'editor method');
    await page.getByRole('tab', { name: 'Details' }).click();
    await page.getByRole('button', { name: 'Choose diets' }).click();
    await page.getByRole('checkbox', { name: 'Vegan' }).check();
    await page.keyboard.press('Escape');
    await expectNoAxeViolations(page, 'editor details');
    await page.getByRole('tab', { name: 'Preview' }).click();
    await expect(
      page.getByRole('tabpanel', { name: 'Preview' }).getByText('Simmer the lentils until soft.'),
    ).toBeVisible();
    await expectNoAxeViolations(page, 'editor preview');
    await page.getByRole('button', { name: 'Save recipe' }).click();

    await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    // The toast sits above the dock, not under it.
    const toast = page.getByText(`Saved ${name}.`);
    await expect(toast).toBeVisible();
    const toastBox = await toast.boundingBox();
    const dockBox = await dock.boundingBox();
    expect((toastBox?.y ?? 0) + (toastBox?.height ?? 0), 'toast above the dock').toBeLessThanOrEqual(dockBox?.y ?? 0);
    await page.setViewportSize({ width: 1280, height: 720 });
    // Metric is the instance default, so the cups show converted, with what was written kept.
    const lentils = page.getByRole('listitem').filter({ hasText: 'red lentils' });
    await expect(lentils).toContainText('350 ml');
    await expect(lentils).toContainText('Written as 1½ cups');
    await expectNoAxeViolations(page, 'recipe page');
    return page.url().split('/').pop() ?? '';
  });

  await test.step('a Private recipe is 404 signed out', async () => {
    // The `request` fixture has no session cookie; page.request shares the signed-in browser's.
    expect((await request.get(`/api/recipes/${recipeId}`)).status()).toBe(404);
    expect((await page.request.get(`/api/recipes/${recipeId}`)).status()).toBe(200);
  });

  await test.step('edit', async () => {
    await page.getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByLabel('Recipe name')).toHaveValue(name);
    await page.getByLabel('Recipe name').fill(renamed);
    // Leaving by the dock with unsaved changes asks first; Keep editing stays with the edit.
    await dock.getByRole('link', { name: 'Library' }).click();
    const discard = page.getByRole('alertdialog', { name: 'Discard your changes?' });
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Keep editing' }).click();
    await expect(discard).toBeHidden();
    await expect(page.getByLabel('Recipe name')).toHaveValue(renamed);
    await page.getByRole('button', { name: 'Save recipe' }).click();
    await expect(page.getByRole('heading', { level: 1, name: renamed })).toBeVisible();
  });

  await test.step('history', async () => {
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'History' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Version history' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Version \d$/ })).toHaveText(['Version 2', 'Version 1']);
    await expect(page.getByText('Changed: Name')).toBeVisible();
    await expect(page.getByText('First version')).toBeVisible();
    await expectNoAxeViolations(page, 'history');

    await page.getByRole('link', { name: 'Version 1' }).click();
    await expect(page.getByRole('article').getByText(name, { exact: true })).toBeVisible();
    await expectNoAxeViolations(page, 'version 1');
    await page.getByRole('link', { name: 'Back to the recipe' }).click();
  });

  await test.step('share sheet: a recipe without a cover can be shared too', async () => {
    await page.getByRole('button', { name: 'Share' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('radio', { name: 'Private' })).toBeChecked();
    await expect(sheet.getByRole('radio', { name: 'Unlisted' })).toBeEnabled();
    await expect(sheet.getByRole('radio', { name: 'Public' })).toBeEnabled();
    await expectNoAxeViolations(page, 'share sheet');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  await test.step('remix', async () => {
    // This recipe stays Private, so no second user sees it: the admin remixes their own recipe
    // (allowed, Product decision 3). The page offers Remix only to non-owners, so this goes through the API.
    const res = await page.request.post(`/api/recipes/${recipeId}/adaptations`);
    expect(res.status()).toBe(201);
    const copy = (await res.json()) as { id: string; visibility: string };
    expect(copy.visibility).toBe('private');

    await page.goto(`/recipes/${copy.id}`);
    await expect(page.getByRole('heading', { level: 1, name: renamed })).toBeVisible();
    await expect(page.getByText(`Remixed from ${renamed} by Ada`)).toBeVisible();
    await page.getByRole('link', { name: renamed }).click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipeId}$`));

    await dock.getByRole('link', { name: 'Library' }).click();
    await expect(page.getByRole('link', { name: renamed })).toHaveCount(2);
  });

  await test.step('preferences', async () => {
    await page.getByRole('button', { name: 'Your account' }).click();
    await expect(page.getByRole('menuitem', { name: 'Profile' })).toBeVisible();
    await expectNoAxeViolations(page, 'user menu');
    await page.getByRole('menuitem', { name: 'Profile' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Your profile' })).toBeVisible();
    await expectNoAxeViolations(page, 'profile');
    await page.getByRole('link', { name: 'Appearance' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Preferences' })).toBeVisible();
    await expectNoAxeViolations(page, 'preferences appearance');
    await page.getByRole('link', { name: 'Food' }).click();
    // Flip both, so there is always a change to save, also when this stack already holds an earlier run's choices.
    const flip = async (dropdown: string, option: string): Promise<boolean> => {
      await page.getByRole('button', { name: dropdown }).click();
      const box = page.getByRole('dialog').getByRole('checkbox', { name: option });
      const now = !(await box.isChecked());
      await box.setChecked(now);
      await expectNoAxeViolations(page, `preferences, ${dropdown} open`);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toHaveText('Saved.');
      return now;
    };
    const vegetarian = await flip('Choose diets', 'Vegetarian');
    const peanuts = await flip('Choose allergens', 'Peanuts');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Remove Vegetarian' })).toHaveCount(vegetarian ? 1 : 0);
    await expect(page.getByRole('button', { name: 'Remove Peanuts' })).toHaveCount(peanuts ? 1 : 0);
    await expectNoAxeViolations(page, 'preferences food');
  });

  // Same session, so no second sign-in against the rate limit.
  await test.step('375 px: no screen scrolls sideways', async () => {
    await page.setViewportSize({ width: 375, height: 812 });
    const fits = async (name: string): Promise<void> =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(375);
    const visit = async (path: string, heading: string | RegExp): Promise<void> => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await fits(path);
    };
    await visit('/recipes', 'Library');
    await visit(`/recipes/${recipeId}`, renamed);
    await page.getByRole('button', { name: 'Share' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    // Fixed, so it never adds to the page's scrollWidth: check the sheet itself.
    expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth), 'share sheet').toBe(true);
    await page.keyboard.press('Escape');
    await visit(`/recipes/${recipeId}/edit`, 'Edit recipe');
    for (const tab of ['Ingredients', 'Method', 'Details', 'Preview']) {
      await page.getByRole('tab', { name: tab }).click();
      await fits(`editor ${tab}`);
    }
    await visit(`/recipes/${recipeId}/history`, 'Version history');
    await visit('/settings/preferences', 'Preferences');
    await visit('/settings/food', 'Preferences');
    await visit('/settings/data', 'Preferences');
    await visit('/admin/instance', 'Admin');
    await visit('/admin/people', 'Admin');
    await visit('/admin/backup', 'Admin');
    await visit('/styleguide', 'Styleguide');
  });

  await test.step('right to left: library, recipe page and editor still fit and pass axe', async () => {
    // No RTL language ships yet; flipping <html dir> is what one would do, and the app follows it.
    for (const [path, heading] of [
      ['/recipes', 'Library'],
      [`/recipes/${recipeId}`, renamed],
      [`/recipes/${recipeId}/edit`, 'Edit recipe'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await page.evaluate(() => {
        document.documentElement.dir = 'rtl';
      });
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(375);
      await expectNoAxeViolations(page, `${path} right to left`);
    }
  });
});
