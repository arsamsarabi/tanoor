import { createServer, type Server } from 'node:http';
import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. The stack needs
// deploy/docker/compose.e2e.yaml, which lets the worker reach the fixture server this spec starts. Each
// run uses its own page addresses, so it can run again on the same stack.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const PORT = 4599;
const fixtures = `http://host.docker.internal:${PORT}`;
const run = Date.now();
const name = `Fixture lentil soup ${run}`;

// Synthetic: written for this test, not copied from a site.
const recipe = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', name: 'Fixture kitchen' },
    {
      '@type': ['Recipe'],
      name,
      author: { '@type': 'Person', name: 'Test Cook' },
      recipeIngredient: ['200 g red lentils', 'a good glug of oil'],
      recipeInstructions: [
        { '@type': 'HowToSection', name: 'Soup', itemListElement: [{ '@type': 'HowToStep', text: 'Simmer.' }] },
      ],
      prepTime: 'PT10M',
    },
  ],
};
const page200 = (head: string): string =>
  `<!doctype html><html lang="en"><head><title>Fixture</title>${head}</head><body></body></html>`;

let server: Server;
test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url?.startsWith('/inward')) {
      res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' }).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(
      req.url?.startsWith('/recipe')
        ? page200(`<script type="application/ld+json">${JSON.stringify(recipe)}</script>`)
        : page200(''),
    );
  });
  await new Promise<void>((resolve) => server.listen(PORT, '0.0.0.0', resolve));
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

// Better Auth allows three sign-ins per ten seconds from one address: wait the window out and try again.
async function signIn(page: Page): Promise<void> {
  const account = page.getByRole('button', { name: 'Your account' });
  await page.goto('/sign-in');
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByLabel('Email').fill(admin.email);
    await page.getByLabel('Password').fill(admin.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    const ok = await expect(account)
      .toBeVisible({ timeout: 6000 })
      .then(
        () => true,
        () => false,
      );
    if (ok) return;
    await page.waitForTimeout(11_000);
  }
  await expect(account).toBeVisible();
}

test('@import a recipe page becomes a draft to check; a page without one is written by hand', async ({ page }) => {
  // Axe runs in every palette at each checkpoint.
  test.setTimeout(180_000);
  await signIn(page);
  await page.setViewportSize({ width: 375, height: 812 });

  await test.step('import a schema.org recipe', async () => {
    await page.goto('/recipes/new');
    await page.getByRole('link', { name: 'Import from a link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Import a recipe' })).toBeVisible();
    await expectNoAxeViolations(page, 'import');
    await page.getByLabel('Recipe or video link').fill(`${fixtures}/recipe/${run}`);
    await page.getByRole('button', { name: 'Import' }).click();

    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible({ timeout: 30_000 });
    const review = page.getByRole('region', { name: 'Imported, not checked yet' });
    await expect(review).toContainText('Ingredients');
    await expect(page.getByRole('listitem').filter({ hasText: 'a good glug of oil' })).toContainText('Kept as written');
    await expect(page.getByRole('link', { name: 'host.docker.internal' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await expectNoAxeViolations(page, 'unchecked import');
  });

  await test.step('edit, then mark as checked', async () => {
    await page.getByRole('link', { name: 'Edit and check' }).click();
    await page.getByLabel('Recipe name').fill(`${name} checked`);
    await page.getByRole('button', { name: 'Save recipe' }).click();
    const review = page.getByRole('region', { name: 'Imported, not checked yet' });
    await expect(review).not.toContainText('Name');
    await review.getByRole('button', { name: 'Mark as checked' }).click();
    await expect(review).toBeHidden();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: `${name} checked` })).toBeVisible();
    await expect(review).toBeHidden();
    await expect(page.getByRole('link', { name: 'host.docker.internal' })).toBeVisible();
  });

  await test.step('a redirect to a private address is refused', async () => {
    await page.goto('/recipes/import');
    await page.getByLabel('Recipe or video link').fill(`${fixtures}/inward/${run}`);
    await page.getByRole('button', { name: 'Import' }).click();
    await expect(page.getByRole('status').filter({ hasText: "Couldn't open that page." })).toBeVisible({
      timeout: 30_000,
    });
  });

  await test.step('no recipe: write it by hand with the source kept', async () => {
    const url = `${fixtures}/article/${run}`;
    await page.getByLabel('Recipe or video link').fill(url);
    await page.getByRole('button', { name: 'Import' }).click();
    const row = page.getByRole('listitem').filter({ hasText: url });
    await expect(row).toContainText('no recipe Tanoor can read', { timeout: 30_000 });
    await expectNoAxeViolations(page, 'failed import');
    await row.getByRole('link', { name: 'Write it yourself' }).click();
    await expect(page.getByText(`The source is saved with this recipe: ${url}`)).toBeVisible();
    await page.getByLabel('Recipe name').fill(`By hand ${run}`);
    await page.getByRole('button', { name: 'Save recipe' }).click();
    await expect(page.getByRole('heading', { level: 1, name: `By hand ${run}` })).toBeVisible();
    await expect(page.getByRole('link', { name: 'host.docker.internal' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Imported, not checked yet' })).toBeHidden();
  });
});
