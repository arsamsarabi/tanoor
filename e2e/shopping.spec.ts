import { devices, expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. Each run makes
// its own uniquely named list, so it can run again on that stack.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
/** Better Auth allows three sign-ins per ten seconds from one address. */
const RATE_WINDOW_MS = 11_000;

// A phone: this is used in a shop.
test.use({ viewport: devices['Pixel 7'].viewport, hasTouch: true });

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
    expect(await submit()).toBe(200);
  }
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

test('@lists start a list, add, tick off, change, remove and delete it on a phone', async ({ page, context }) => {
  test.setTimeout(240_000);
  const name = `Weekly ${Date.now()}`;
  await signIn(page);

  await test.step('the dock fits the narrowest phone, with New in the middle', async () => {
    const size = page.viewportSize() ?? { width: 412, height: 839 };
    await page.setViewportSize({ width: 320, height: 640 });
    const dock = page.getByRole('navigation', { name: 'Main' });
    const links = dock.getByRole('link');
    await expect(links).toHaveCount(5);
    await expect(links.nth(2)).toHaveAccessibleName('New');
    const box = await dock.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 320).toBe(true);
    await page.setViewportSize(size);
  });

  await test.step('the dock leads to the lists; a new one opens', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Shopping' }).click();
    await page.getByLabel('List name').fill(name);
    await page.getByRole('button', { name: 'Add list' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expectNoAxeViolations(page, 'empty shopping list');
  });

  const potatoes = page.getByRole('checkbox', { name: '2 kg potatoes' });
  await test.step('adds items, keeping the field ready for the next', async () => {
    const field = page.getByLabel('Add an item');
    await field.fill('2 kg potatoes');
    await field.press('Enter');
    await expect(potatoes).toBeVisible();
    await expect(field).toBeFocused();
    await field.fill('milk, semi-skimmed');
    await field.press('Enter');
    await expect(page.getByRole('checkbox', { name: 'milk, semi-skimmed' })).toBeVisible();
  });

  await test.step('ticks by tapping the words, and it is still ticked after a reload', async () => {
    const saved = page.waitForResponse((r) => r.request().method() === 'PATCH');
    await page.getByText('2 kg potatoes', { exact: true }).tap();
    await expect(potatoes).toBeChecked();
    expect((await saved).ok()).toBe(true);
    await expect(page.getByText('Left to buy: 1 of 2')).toBeVisible();
    await page.reload();
    await expect(potatoes).toBeChecked();
    await expectNoAxeViolations(page, 'shopping list');
  });

  await test.step('changes the amount and removes an item', async () => {
    await page.getByRole('button', { name: 'Edit potatoes' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'One more' }).click();
    await expectNoAxeViolations(page, 'edit item');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('checkbox', { name: '3 kg potatoes' })).toBeVisible();
    await page.getByRole('button', { name: 'Edit milk, semi-skimmed' }).click();
    await sheet.getByRole('button', { name: 'Remove from list' }).click();
    await expect(page.getByRole('checkbox', { name: 'milk, semi-skimmed' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();
  });

  await test.step('offline, the open list stays and cannot be changed', async () => {
    await context.setOffline(true);
    await expect(page.getByText('You are offline. Changes need a connection.')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: '3 kg potatoes' })).toBeDisabled();
    await context.setOffline(false);
  });

  await test.step('renames, then deletes after a confirm', async () => {
    await page.getByRole('button', { name: 'Rename list' }).click();
    await page.getByLabel('List name').fill(`${name} shop`);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1, name: `${name} shop` })).toBeVisible();
    await page.getByRole('button', { name: 'Delete list' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Shopping lists' })).toBeVisible();
    await expect(page.getByRole('link', { name: `${name} shop` })).toHaveCount(0);
  });
});
