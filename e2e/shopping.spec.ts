import { fileURLToPath } from 'node:url';
import { devices, expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. Each run makes
// its own uniquely named list, so it can run again on that stack.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const photo = fileURLToPath(new URL('./fixtures/soup.jpg', import.meta.url));
/** Better Auth allows three sign-ins per ten seconds from one address. */
const RATE_WINDOW_MS = 11_000;

// A phone: this is used in a shop.
test.use({ viewport: devices['Pixel 7'].viewport, hasTouch: true });

async function signIn(page: Page, email = admin.email): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(admin.password);
  for (let attempt = 1; ; attempt++) {
    const answered = page.waitForResponse((r) => r.url().includes('/api/auth/sign-in/email'));
    await page.getByRole('button', { name: 'Sign in' }).click();
    if ((await answered).status() !== 429 || attempt === 3) break;
    await page.waitForTimeout(RATE_WINDOW_MS);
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
    await expect(page.getByRole('heading', { level: 1, name: 'Shopping' })).toBeVisible();
    await expect(page.getByRole('link', { name: `${name} shop` })).toHaveCount(0);
  });
});

test('@lists share a list with a household: a member shops from it, a viewer only reads', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  const name = `Shared shop ${stamp}`;
  const email = `sam-${stamp}@example.com`;
  const headers = { origin: baseURL ?? '' };
  const post = async <T>(from: Page, url: string, data: object): Promise<T> => {
    const res = await from.request.post(url, { headers, data });
    expect(res.ok(), url).toBe(true);
    return (await res.json()) as T;
  };

  await signIn(page);
  await post(page, '/api/auth/admin/create-user', { email, password: admin.password, name: 'Sam', role: 'user' });
  const household = await post<{ id: string }>(page, '/api/households', { name: `Home ${stamp}` });
  const list = await post<{ id: string }>(page, '/api/shopping-lists', { name });
  await post(page, `/api/shopping-lists/${list.id}/items`, { name: 'eggs' });
  const { code } = await post<{ code: string }>(page, `/api/households/${household.id}/invites`, {
    roleName: 'member',
  });

  const context = await browser.newContext({ baseURL: baseURL ?? '', viewport: devices['Pixel 7'].viewport });
  const cook = await context.newPage();
  await signIn(cook, email);
  expect((await cook.request.get(`/api/shopping-lists/${list.id}`)).status()).toBe(404);
  await post(cook, '/api/household-invites/accept', { code });

  await test.step('the owner switches sharing on', async () => {
    await page.goto(`/shopping/${list.id}`);
    await page.getByRole('button', { name: 'Share with household' }).click();
    const toggle = page.getByRole('switch', { name: `Share with Home ${stamp}` });
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expectNoAxeViolations(page, 'share a shopping list');
  });

  const eggs = cook.getByRole('checkbox', { name: 'eggs' });
  await test.step('the member finds it in Shopping, ticks an item and adds one', async () => {
    await cook.goto('/shopping');
    await cook.getByRole('link', { name }).click();
    await expect(cook.getByRole('button', { name: 'Delete list' })).toHaveCount(0);
    const saved = cook.waitForResponse((r) => r.request().method() === 'PATCH');
    await eggs.click();
    expect((await saved).ok()).toBe(true);
    await cook.getByLabel('Add an item').fill('flour');
    await cook.getByLabel('Add an item').press('Enter');
    await expect(cook.getByRole('checkbox', { name: 'flour' })).toBeVisible();
    await expectNoAxeViolations(cook, 'shared shopping list');
  });

  await test.step('as a viewer they can only look', async () => {
    const me = (await (await cook.request.get('/api/auth/get-session')).json()) as { user: { id: string } };
    const role = await page.request.patch(`/api/households/${household.id}/members/${me.user.id}`, {
      headers,
      data: { roleName: 'viewer' },
    });
    expect(role.ok()).toBe(true);
    await cook.reload();
    await expect(eggs).toBeChecked();
    await expect(eggs).toBeDisabled();
    await expect(cook.getByLabel('Add an item')).toHaveCount(0);
    await expectNoAxeViolations(cook, 'read-only shopping list');
  });
  await context.close();
});

test('@lists the pantry marks what you already have, for you and whoever you share it with', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const stamp = Date.now();
  // The admin's pantry outlives a run, so every name carries the stamp.
  const have = `x${stamp} Potatoes`;
  const wanted = `2 kg x${stamp} potato`;
  const email = `kim-${stamp}@example.com`;
  const headers = { origin: baseURL ?? '' };
  const post = async <T>(from: Page, url: string, data: object): Promise<T> => {
    const res = await from.request.post(url, { headers, data });
    expect(res.ok(), url).toBe(true);
    return (await res.json()) as T;
  };
  const listWith = async (from: Page): Promise<string> => {
    const { id } = await post<{ id: string }>(from, '/api/shopping-lists', { name: `Pantry check ${stamp}` });
    for (const name of [`x${stamp} potato`, `x${stamp} sweet potatoes`]) {
      await post(from, `/api/shopping-lists/${id}/items`, {
        name,
        ...(name.endsWith('potato') ? { quantity: { value: 2 }, unitText: 'kg' } : {}),
      });
    }
    return id;
  };

  await signIn(page);

  await test.step('lives under Shopping, keeps an amount, and keeps one of each', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Shopping' }).click();
    await page.getByRole('navigation', { name: 'Shopping sections' }).getByRole('link', { name: 'Pantry' }).click();
    const field = page.getByLabel('Add to the pantry');
    await field.fill(`3 kg ${have}`);
    await field.press('Enter');
    await expect(page.getByRole('button', { name: `Remove ${have}` })).toBeVisible();
    await expect(page.getByText(`3 kg ${have}`)).toBeVisible();
    await expect(field).toBeFocused();
    await field.fill(`x${stamp} potato`);
    await field.press('Enter');
    await expect(page.getByText(`${have} is already in the pantry.`)).toBeVisible();
    await expect(page.getByRole('button', { name: new RegExp(`Remove x${stamp}`) })).toHaveCount(1);
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    const size = page.viewportSize() ?? { width: 412, height: 839 };
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expectNoAxeViolations(page, 'pantry');
    await page.setViewportSize(size);
  });

  const mine = await listWith(page);
  await test.step('marks the match on a list, and drops the mark once ticked', async () => {
    await page.goto(`/shopping/${mine}`);
    const match = page.getByRole('checkbox', { name: `${wanted} Already have` });
    await expect(match).toBeVisible();
    await expect(page.getByText('Already have')).toHaveCount(1);
    await expectNoAxeViolations(page, 'list with a pantry mark');
    await match.click();
    await expect(page.getByRole('checkbox', { name: wanted })).toBeChecked();
    await expect(page.getByText('Already have')).toHaveCount(0);
  });

  await post(page, '/api/auth/admin/create-user', { email, password: admin.password, name: 'Kim', role: 'user' });
  const household = await post<{ id: string }>(page, '/api/households', { name: `Pantry ${stamp}` });
  const { code } = await post<{ code: string }>(page, `/api/households/${household.id}/invites`, {
    roleName: 'member',
  });
  const pantry = (await (await page.request.put('/api/pantry', { headers })).json()) as { id: string };
  const context = await browser.newContext({ baseURL: baseURL ?? '', viewport: devices['Pixel 7'].viewport });
  const cook = await context.newPage();
  await signIn(cook, email);
  await post(cook, '/api/household-invites/accept', { code });
  const theirs = await listWith(cook);

  await test.step('another cook sees neither the pantry nor a mark until it is shared', async () => {
    expect((await cook.request.get(`/api/shopping-lists/${pantry.id}`)).status()).toBe(404);
    await cook.goto(`/shopping/${theirs}`);
    await expect(cook.getByRole('checkbox', { name: wanted })).toBeVisible();
    await expect(cook.getByText('Already have')).toHaveCount(0);
    await page.goto('/shopping/pantry');
    await page.getByRole('button', { name: 'Share with household' }).click();
    await expect(page.getByRole('heading', { name: 'Share your pantry' })).toBeVisible();
    const toggle = page.getByRole('switch', { name: `Share with Pantry ${stamp}` });
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expectNoAxeViolations(page, 'share a pantry');
  });

  await test.step('the member gets the mark, and keeps the shared pantry', async () => {
    await cook.reload();
    await expect(cook.getByRole('checkbox', { name: `${wanted} Already have` })).toBeVisible();
    await cook.goto('/shopping/pantry');
    await cook.getByRole('link', { name: /'s pantry/ }).click();
    await expect(cook.getByRole('button', { name: `Remove ${have}` })).toBeVisible();
    const field = cook.getByLabel('Add to the pantry');
    await field.fill(`x${stamp} flour`);
    await field.press('Enter');
    await cook.getByRole('button', { name: `Remove x${stamp} flour` }).click();
    await expect(cook.getByRole('button', { name: `Remove x${stamp} flour` })).toHaveCount(0);
    await expectNoAxeViolations(cook, 'shared pantry');
  });

  await test.step('an item takes a date, a place, notes and a photo, and a list says when it is past', async () => {
    await page.goto('/shopping/pantry');
    await page.getByRole('button', { name: `Open ${have}` }).click();
    const sheet = page.getByRole('dialog', { name: have });
    await sheet.getByLabel('Expiry date').fill('2001-05-04');
    await sheet.getByRole('radio', { name: 'Fridge' }).click();
    await sheet.getByLabel('Notes').fill('Bottom drawer');
    await sheet.locator('input[type="file"]').setInputFiles(photo);
    const crop = page.getByRole('dialog', { name: 'Crop the photo' });
    await crop.getByRole('button', { name: 'Use photo' }).click();
    await expect(crop).toBeHidden();
    await expect(sheet.getByText('Preparing the photo…')).toHaveCount(0, { timeout: 30_000 });
    const size = page.viewportSize() ?? { width: 412, height: 839 };
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expectNoAxeViolations(page, 'pantry item');
    await sheet.getByRole('button', { name: 'Save' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('heading', { level: 2, name: 'Fridge' })).toBeVisible();
    // The date shows on the item and again in the use-up panel, so take the first.
    await expect(page.getByText('Expired 4 May 2001').first()).toBeVisible();
    await expect(page.getByRole('button', { name: `Open ${have}` })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expectNoAxeViolations(page, 'pantry with details');
    await page.setViewportSize(size);
    await cook.goto(`/shopping/${theirs}`);
    await expect(cook.getByRole('checkbox', { name: `${wanted} Already have · expired` })).toBeVisible();
    await cook.goto(`/shopping/${pantry.id}`);
  });

  await test.step('as a viewer they can only look', async () => {
    const me = (await (await cook.request.get('/api/auth/get-session')).json()) as { user: { id: string } };
    const role = await page.request.patch(`/api/households/${household.id}/members/${me.user.id}`, {
      headers,
      data: { roleName: 'viewer' },
    });
    expect(role.ok()).toBe(true);
    await cook.reload();
    await cook.getByRole('button', { name: `Open ${have}` }).click();
    const sheet = cook.getByRole('dialog', { name: have });
    await expect(sheet.getByText('Bottom drawer')).toBeVisible();
    await expect(sheet.getByRole('img', { name: `Photo of ${have}` })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Save' })).toHaveCount(0);
    await expectNoAxeViolations(cook, 'pantry item, read only');
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(cook.getByLabel('Add to the pantry')).toHaveCount(0);
    await expect(cook.getByRole('button', { name: `Remove ${have}` })).toHaveCount(0);
  });
  await context.close();
});
