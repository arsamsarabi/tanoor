import { expect, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

test('the API is ready and the web app loads in English @smoke', async ({ page, request }) => {
  const ready = await request.get('/api/ready');
  expect(ready.ok()).toBe(true);

  await page.goto('/');
  await expect(page).toHaveTitle('Tanoor');
  // A fresh instance has no admin yet, so the app sends every visitor to first-run setup; an onboarded one stays on `/`.
  await expect(page).toHaveURL(/\/(setup)?$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Set up Tanoor|Tanoor)$/);
});

// /styleguide skips the setup redirect, so this runs on a fresh instance and an onboarded one alike.
test('the styleguide passes axe in both palettes and is not indexed @smoke', async ({ page }) => {
  await page.goto('/styleguide');
  await expect(page.getByRole('heading', { level: 1, name: 'Styleguide' })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await expectNoAxeViolations(page, 'the styleguide');
});
