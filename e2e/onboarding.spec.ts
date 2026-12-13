import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Needs a fresh instance (no account yet) whose setup code is 4242: start the stack with
// TANOOR_SETUP_CODE=4242 and run `bun run e2e:onboarding`. The smoke test accepts any state, so the
// two specs can run in either order; this one can run only once per database.
const admin = { name: 'Ada', email: 'ada@example.com', password: 'correct horse battery' };

// Onboarding can only run once per database, so a retry would hide the real failure.
test.describe.configure({ retries: 0 });

test.describe
  .serial('@onboarding', () => {
    test('@onboarding first run: setup code, admin, purpose, get ready, sign out, sign in', async ({ page }) => {
      // Axe runs in every palette at each checkpoint, which outlasts the default 30 s on a slow runner.
      test.setTimeout(240_000);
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
      // The optional last step: an invite link for this invite-only instance, then the library.
      await expect(page.getByRole('heading', { level: 2, name: 'Get your Tanoor ready' })).toBeVisible();
      await page.getByRole('button', { name: 'Create invite link' }).click();
      await expect(page.getByLabel('Invite link')).toBeVisible();
      await expectNoAxeViolations(page, 'setup step 3');
      await page.getByRole('link', { name: 'Go to your library' }).click();
      // A new account is welcomed once; e2e/welcome.spec.ts covers the welcome itself. The later specs
      // sign in as this admin, so wait for the skip to be saved.
      await expect(page).toHaveURL(/\/welcome$/);
      const skipped = page.waitForResponse(
        (r) => r.url().endsWith('/api/me/onboarding') && r.request().method() === 'PUT',
      );
      await page.getByRole('button', { name: 'Skip welcome' }).click();
      expect((await skipped).ok()).toBe(true);
      // Signed in, home is Explore.
      await expect(page).toHaveURL(/\/$/);

      await page.getByRole('button', { name: 'Your account' }).click();
      await page.getByRole('menuitem', { name: 'Admin' }).click();
      await page.getByRole('link', { name: 'People' }).click();
      await expect(page.getByRole('radio', { name: 'People I invite' })).toBeChecked();
      await page.getByRole('button', { name: 'Create invite link' }).click();
      await expect(page.getByLabel('Invite link')).toBeVisible();
      await expectNoAxeViolations(page, 'instance settings and invites');

      await page.getByRole('button', { name: 'Your account' }).click();
      await page.getByRole('menuitem', { name: 'Sign out' }).click();
      // Explore is closed to visitors here, so signing out lands on sign-in.
      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole('button', { name: 'Your account' })).toBeHidden();
      await page.goto('/sign-in');
      await expectNoAxeViolations(page, 'sign in');
      await page.getByLabel('Email').fill(admin.email);
      await page.getByLabel('Password').fill(admin.password);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
    });

    test('@onboarding sign-up without an invite is explained, not offered', async ({ page }) => {
      await page.goto('/sign-up');
      await expect(page.getByText('This Tanoor is invite-only. Open the invite link you were sent.')).toBeVisible();
      await expectNoAxeViolations(page, 'sign up');
    });

    test('@onboarding the signed-out pages pass axe', async ({ page }) => {
      // Signed out on an onboarded instance: before setup, every one of these redirects to /setup.
      for (const [path, heading] of [
        // Explore is closed to visitors on this instance, so the landing page is sign-in.
        ['/', 'Sign in'],
        ['/forgot-password', 'Reset your password'],
        // No token in the link: the page says the link is bad and offers a new one.
        ['/reset-password', 'Choose a new password'],
        ['/verify-email', 'Confirm your email'],
      ] as const) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        await expectNoAxeViolations(page, path);
      }
    });
  });
