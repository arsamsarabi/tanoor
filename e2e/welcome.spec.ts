import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack: the admin that spec created adds a new cook.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const password = 'correct horse battery';

// Better Auth allows three sign-ins per ten seconds from one address, and the specs before this one have just
// made several, so a refused attempt waits the window out and tries again.
const RATE_WINDOW_MS = 11_000;

async function signIn(page: Page, email: string): Promise<void> {
  const account = page.getByRole('button', { name: 'Your account' });
  await page.goto('/sign-in');
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(email === admin.email ? admin.password : password);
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

test('@welcome a new cook is welcomed once, on any device', async ({ page, browser, baseURL }) => {
  test.setTimeout(180_000);
  const email = `wim-${Date.now()}@example.com`;
  await signIn(page, admin.email);
  const made = await page.request.post('/api/auth/admin/create-user', {
    headers: { origin: baseURL ?? '' },
    data: { email, password, name: 'Wim', role: 'user' },
  });
  expect(made.ok()).toBe(true);

  const first = await browser.newContext({ baseURL: baseURL ?? '' });
  const cook = await first.newPage();
  await signIn(cook, email);
  await expect(cook).toHaveURL(/\/welcome$/);

  await test.step('deep links are left alone', async () => {
    await cook.goto('/settings/food');
    await expect(cook).toHaveURL(/\/settings\/food$/);
  });

  await test.step('how you cook, then the first recipe', async () => {
    await cook.goto('/recipes');
    await expect(cook).toHaveURL(/\/welcome$/);
    await expect(cook.getByRole('button', { name: 'Choose allergens' })).toBeVisible();
    await expectNoAxeViolations(cook, 'welcome, how you cook');
    await cook.getByRole('button', { name: 'Next' }).click();
    await expect(cook.getByRole('link', { name: 'Import from a link' })).toBeVisible();
    await expectNoAxeViolations(cook, 'welcome, first recipe');
    const saved = cook.waitForResponse((r) => r.url().endsWith('/api/me/onboarding') && r.request().method() === 'PUT');
    await cook.getByRole('link', { name: 'Write it yourself' }).click();
    expect((await saved).ok()).toBe(true);
    await expect(cook).toHaveURL(/\/recipes\/new$/);
    await cook.goto('/');
    await expect(cook).toHaveURL(/\/$/);
  });
  await first.close();

  const second = await browser.newContext({ baseURL: baseURL ?? '' });
  const elsewhere = await second.newPage();
  await signIn(elsewhere, email);
  await expect(elsewhere.getByRole('heading', { level: 1, name: 'Explore' })).toBeVisible();
  await expect(elsewhere).toHaveURL(/\/$/);
  await second.close();
});
