import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

// Needs a fresh instance (no account yet) whose setup code is 4242: start the stack with
// TANOOR_SETUP_CODE=4242 and run `bun run e2e:onboarding`. The smoke test accepts any state, so the
// two specs can run in either order; this one can run only once per database.
const admin = { name: 'Ada', email: 'ada@example.com', password: 'correct horse battery' };
const palettes = [
  { scheme: 'light', id: 'sky-light' },
  { scheme: 'dark', id: 'sky-dark' },
] as const;

/** Runs axe on the page as it is now, in each colour palette (the app follows the system scheme). */
async function expectNoAxeViolations(page: Page, name: string): Promise<void> {
  for (const { scheme, id } of palettes) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(page.locator('html')).toHaveAttribute('data-palette', id);
    // Colours transition on palette change; axe must not read them half-way.
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const found = results.violations.map(
      (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
    );
    expect(found, `${name} in ${id}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
}

// Onboarding can only run once per database, so a retry would hide the real failure.
test.describe.configure({ retries: 0 });

test.describe
  .serial('@onboarding', () => {
    test('@onboarding first run: setup code, admin, purpose, sign out, sign in', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveURL(/\/setup$/);
      await expect(page.getByLabel('Setup code')).toBeVisible();
      await expectNoAxeViolations(page, 'setup step 1');

      await page.getByLabel('Your name').fill(admin.name);
      await page.getByLabel('Email').fill(admin.email);
      await page.getByLabel('Password').fill(admin.password);
      await page.getByLabel('Setup code').fill('4242');
      await page.getByRole('button', { name: 'Continue' }).click();

      await expect(page.getByRole('radio', { name: 'Family and friends' })).toBeVisible();
      await expectNoAxeViolations(page, 'setup step 2');
      await page.getByRole('radio', { name: 'Family and friends' }).check();
      await page.getByRole('button', { name: 'Finish setup' }).click();
      await expect(page).toHaveURL(/\/$/);

      await page.getByRole('link', { name: 'Instance settings' }).click();
      // Not getByText: the hidden native <select> also holds this text.
      await expect(page.getByRole('combobox', { name: 'Who can create an account' })).toHaveText('People I invite');
      await page.getByRole('button', { name: 'Create invite link' }).click();
      await expect(page.getByLabel('Invite link')).toBeVisible();
      await expectNoAxeViolations(page, 'instance settings and invites');

      await page.getByRole('button', { name: 'Sign out' }).click();
      await expect(page.getByRole('button', { name: 'Sign out' })).toBeHidden();
      await page.goto('/sign-in');
      await expectNoAxeViolations(page, 'sign in');
      await page.getByLabel('Email').fill(admin.email);
      await page.getByLabel('Password').fill(admin.password);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
    });

    test('@onboarding sign-up without an invite is explained, not offered', async ({ page }) => {
      await page.goto('/sign-up');
      await expect(page.getByText('This Tanoor is invite-only. Open the invite link you were sent.')).toBeVisible();
      await expectNoAxeViolations(page, 'sign up');
    });
  });
