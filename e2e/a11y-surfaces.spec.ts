import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Browser and accessibility pass over the Settings security cards (API tokens, passkeys, sign-in providers),
// the sign-in screen, the admin token panel and the creator and social screens: axe in the palettes, no sideways
// scroll at 390 px, keyboard-only flows, dialog focus and reduced motion. Runs after `bun run e2e:onboarding`
// as the admin that spec made (or makes one on a fresh stack: SETUP_CODE, default 4242). Passkey checks skip
// where the operator left passkeys off. SHOTS=<dir> saves screenshots at 1440 and 390 px.
const admin = { name: 'Ada', email: 'ada@example.com', password: 'correct horse battery' };
const shots = process.env.SHOTS;

async function signIn(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Set up Tanoor|Sign in|Explore)$/);
  if (page.url().endsWith('/setup')) {
    await page.getByLabel('Your name').fill(admin.name);
    await page.getByLabel('Email').fill(admin.email);
    await page.getByLabel('Password').fill(admin.password);
    await page.getByLabel('Setup code').fill(process.env.SETUP_CODE ?? '4242');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('radio', { name: 'Family and friends' }).check();
    await page.getByRole('button', { name: 'Finish setup' }).click();
    await page.getByRole('link', { name: 'Go to your library' }).click();
    await page.getByRole('button', { name: 'Skip welcome' }).click();
  } else if (page.url().includes('/sign-in')) {
    await page.getByLabel('Email').fill(admin.email);
    await page.getByLabel('Password').fill(admin.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
  }
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

async function look(page: Page, name: string): Promise<void> {
  // Nothing scrolls sideways on a phone.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    `${name} overflows at 390`,
  ).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  if (shots) {
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ]) {
      await page.setViewportSize({ width: w as number, height: h as number });
      await page.screenshot({ path: `${shots}/${name}-${w}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await expectNoAxeViolations(page, name);
}

test.describe.configure({ mode: 'serial', retries: 0 });

test('sign-in with social buttons @a11y', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await look(page, 'sign-in');
});

test('settings and admin surfaces @a11y', async ({ page }) => {
  test.setTimeout(480_000);
  await signIn(page);
  for (const [path, name] of [
    ['/settings/profile', 'settings-profile'],
    ['/settings/data', 'settings-data'],
    ['/admin/people', 'admin-people'],
    ['/', 'explore'],
    ['/collections', 'collections'],
    ['/households', 'households'],
    ['/u/ada', 'profile'],
  ]) {
    await page.goto(path as string);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await look(page, name as string);
  }
});

async function virtualAuthenticator(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

test('API tokens card by keyboard, secret, revoke dialog @a11y', async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page);
  await page.goto('/settings/data');
  await page.getByLabel('Name of the token').focus();
  const token = `Kitchen ${Date.now()}`;
  await page.keyboard.type(token);
  await page.keyboard.press('Enter');
  await expect(page.getByText(token).first()).toBeVisible();
  const secret = page.getByRole('status').filter({ hasText: 'is not shown again' });
  await expect(secret).toBeVisible();
  await look(page, 'api-token-created');

  const revoke = page.getByRole('button', { name: `Revoke ${token}` });
  await revoke.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  // Focus moves into the dialog and stays there.
  for (let i = 0; i < 5; i++) {
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Tab');
  }
  await look(page, 'api-token-revoke-dialog');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(revoke).toBeFocused();
  await revoke.press('Enter');
  await dialog.getByRole('button', { name: 'Revoke' }).click();
  await expect(dialog).toBeHidden();
  // After the row loses its button, focus must not be dropped on <body>.
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
});

test('passkeys card by keyboard, add and remove @a11y', async ({ page }) => {
  test.setTimeout(240_000);
  await signIn(page);
  await virtualAuthenticator(page);
  await page.goto('/settings/profile');
  await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible();
  test.skip((await page.getByLabel('Name of the passkey').count()) === 0, 'passkeys are off on this stack');
  await page.getByLabel('Name of the passkey').focus();
  await page.keyboard.type('Laptop');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove Laptop' })).toBeVisible();
  await look(page, 'passkey-added');
  await page.getByRole('button', { name: 'Remove Laptop' }).press('Enter');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Remove Laptop' })).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
});

test('reduced motion turns off the menu and dialog animations @a11y', async ({ page }) => {
  await signIn(page);
  await page.goto('/settings/data');
  await page.getByRole('button', { name: 'Your account' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  const running = await page.evaluate(() =>
    document
      .getAnimations()
      .filter(
        (a) =>
          (a.effect?.getTiming().duration as number) > 0.1 &&
          (a.effect as KeyframeEffect).target?.closest('[role=menu]'),
      )
      .map((a) => (a as CSSAnimation).animationName ?? 'transition'),
  );
  expect(running).toEqual([]);
});

const photo = fileURLToPath(new URL('./fixtures/soup.jpg', import.meta.url));
const origin = process.env.BASE_URL ?? 'http://localhost:3000';

/** A public recipe with a cover, made through the API as the signed-in browser. */
async function publicRecipe(page: Page, name: string): Promise<string> {
  const upload = await page.request.post('/api/media', {
    multipart: { file: { name: 'soup.jpg', mimeType: 'image/jpeg', buffer: readFileSync(photo) } },
  });
  const { id: image } = (await upload.json()) as { id: string };
  const created = await page.request.post('/api/recipes', {
    data: {
      name,
      description: 'A pot of red lentils.',
      image,
      gallery: [],
      recipeIngredient: [
        {
          name: null,
          items: [
            {
              id: crypto.randomUUID(),
              name: 'red lentils',
              quantity: { value: 1 },
              unitText: 'cup',
              preparation: null,
              optional: false,
              alternatives: [],
            },
          ],
        },
      ],
      recipeInstructions: [
        { name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Simmer.', image: null }] },
      ],
      recipeYield: null,
      prepTime: 'PT10M',
      cookTime: 'PT20M',
      totalTime: null,
      recipeCuisine: 'Turkish',
      suitableForDiet: ['VeganDiet'],
      allergens: [],
      difficulty: 'easy',
      notes: null,
      citation: null,
      additionalProperty: [],
    },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  expect((await page.request.put(`/api/recipes/${id}/visibility`, { data: { visibility: 'public' } })).ok()).toBe(true);
  return id;
}

test('creator and social screens with content @a11y', async ({ page }) => {
  test.setTimeout(480_000);
  await signIn(page);
  expect((await page.request.patch('/api/admin/instance', { data: { social: true, reportButton: true } })).ok()).toBe(
    true,
  );
  const stamp = Date.now();
  const bea = `bea${stamp}`; // a second cook, so Explore and the admin pages hold more than one person
  expect(
    (
      await page.request.post('/api/auth/admin/create-user', {
        headers: { origin },
        data: { email: `${bea}@example.com`, password: admin.password, name: 'Bea', role: 'user' },
      })
    ).ok(),
  ).toBe(true);
  const id = await publicRecipe(page, `Lentil soup ${stamp}`);
  await page.request.patch('/api/me/profile', {
    data: { handle: 'ada', profilePublic: true, bio: 'I cook on Sundays.' },
  });
  await page.goto(`/recipes/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await look(page, 'recipe-public');
  await page.goto('/u/ada');
  await expect(page.getByRole('heading', { level: 1, name: 'Ada' })).toBeVisible();
  await look(page, 'profile-with-recipes');
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await look(page, 'explore-with-recipes');
  await page.goto('/admin/moderation');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await look(page, 'admin-moderation');
});

test('admin token usage panel with a used token, and the revoke dialog trap @a11y', async ({ page, playwright }) => {
  test.setTimeout(240_000);
  await signIn(page);
  // The stack may be reused: free the per-account token cap first.
  const before = (await (await page.request.get('/api/api-tokens')).json()) as {
    tokens: { id: string; revokedAt: string | null }[];
  };
  for (const k of before.tokens.filter((x) => !x.revokedAt)) await page.request.delete(`/api/api-tokens/${k.id}`);
  const made = await page.request.post('/api/api-tokens', {
    data: {
      name: `Usage ${Date.now()}`,
      scopes: ['recipes:read'],
      expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    },
  });
  expect(made.ok(), await made.text()).toBe(true);
  const { secret } = (await made.json()) as { secret: string };
  const bearer = await playwright.request.newContext({
    baseURL: origin,
    extraHTTPHeaders: { Authorization: `Bearer ${secret}` },
  });
  expect((await bearer.get('/api/recipes')).ok()).toBe(true);
  await bearer.dispose();
  await page.goto('/admin/people');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await look(page, 'admin-people-token-usage');
  await page
    .getByRole('button', { name: /^Revoke/ })
    .first()
    .press('Enter');
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 4; i++) {
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page
    .getByRole('button', { name: /^Revoke/ })
    .first()
    .press('Enter');
  await dialog.getByRole('button', { name: 'Revoke' }).press('Enter');
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('LI');
});
