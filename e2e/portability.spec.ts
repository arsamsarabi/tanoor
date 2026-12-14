import { readFileSync } from 'node:fs';
import {
  type APIRequestContext,
  type APIResponse,
  expect,
  type Page,
  request as playwrightRequest,
  test,
} from '@playwright/test';
import { expectNoAxeViolations } from './axe';
import { sha256, tarGz, untar } from './tar';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. It creates one
// extra user per run through an invite. The restore test puts the instance name back when it is done.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
const password = 'correct horse battery';

// Better Auth allows three sign-ins or sign-ups per ten seconds from one address; this spec makes several,
// so a refused attempt waits the window out and tries again.
const RATE_WINDOW_MS = 11_000;

async function signIn(page: Page, email: string, pass: string): Promise<void> {
  const account = page.getByRole('button', { name: 'Your account' });
  await page.goto('/sign-in');
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(pass);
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

/** An invited, signed-in API client for a new user. The admin's page makes the invite. */
async function newUser(page: Page, baseURL: string): Promise<{ api: APIRequestContext; email: string }> {
  const invite = await page.request.post('/api/admin/invites');
  expect(invite.status()).toBe(201);
  const token = new URL(((await invite.json()) as { url: string }).url).searchParams.get('invite') ?? '';
  const email = `bea-${Date.now()}@example.com`;
  const api = await playwrightRequest.newContext({ baseURL });
  const signUp = (): Promise<APIResponse> =>
    api.post('/api/auth/sign-up/email', {
      headers: { origin: baseURL, 'x-tanoor-invite': token },
      data: { email, password, name: 'Bea' },
    });
  let res = await signUp();
  if (res.status() === 429) {
    await page.waitForTimeout(RATE_WINDOW_MS);
    res = await signUp();
  }
  expect(res.status()).toBe(200);
  return { api, email };
}

const recipe = (name: string): Record<string, unknown> => ({
  name,
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [],
  recipeInstructions: [{ name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Stir.', image: null }] }],
  recipeYield: null,
  prepTime: null,
  cookTime: null,
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: [],
  allergens: [],
  difficulty: null,
  notes: null,
  citation: null,
  additionalProperty: [],
});

test('@portability the admin downloads a backup; a user has no panel and gets 403', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  await signIn(page, admin.email, admin.password);

  await test.step('the admin page offers the backup, and its download is a valid archive', async () => {
    await page.goto('/admin/backup');
    await expect(page.getByRole('heading', { name: 'Backup and restore' })).toBeVisible();
    await expectNoAxeViolations(page, 'admin backup page');
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download backup' }).click();
    const file = await (await download).path();
    const parts = untar(readFileSync(file));
    expect([...parts.keys()][0]).toBe('manifest.json');
    const manifest = JSON.parse(parts.get('manifest.json')?.toString() ?? '{}') as {
      format: string;
      tables: Record<string, { sha256: string }>;
    };
    expect(manifest.format).toBe('tanoor-backup');
    expect(Object.keys(manifest.tables)).toContain('recipes');
    for (const [table, { sha256: want }] of Object.entries(manifest.tables)) {
      expect(sha256(parts.get(`data/${table}.json`) ?? ''), table).toBe(want);
    }
  });

  await test.step('a user sees no backup panel and the routes refuse them', async () => {
    const bea = await newUser(page, baseURL ?? '');
    expect((await bea.api.get('/api/admin/backup')).status()).toBe(403);
    expect(
      (
        await bea.api.post('/api/admin/restore', {
          headers: { 'content-type': 'application/gzip' },
          data: Buffer.from([1]),
        })
      ).status(),
    ).toBe(403);
    const signedOut = await playwrightRequest.newContext({ baseURL });
    expect((await signedOut.get('/api/admin/backup')).status()).toBe(401);
    const other = await page.context().browser()?.newPage();
    if (!other) throw new Error('no browser');
    await signIn(other, bea.email, password);
    await other.goto('/admin/backup');
    await expect(other.getByRole('heading', { name: 'Backup and restore' })).toHaveCount(0);
    await other.close();
  });
});

test('@portability a user exports their own recipes and the bundle parses', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  await signIn(page, admin.email, admin.password);
  const bea = await newUser(page, baseURL ?? '');
  const name = `Bea soup ${Date.now()}`;
  const created = await bea.api.post('/api/recipes', { headers: { origin: baseURL ?? '' }, data: recipe(name) });
  expect(created.status()).toBe(201);
  const adminName = `Admin only ${Date.now()}`;
  expect((await page.request.post('/api/recipes', { data: recipe(adminName) })).status()).toBe(201);

  const meal = { startDate: '2027-01-04', mealSlot: 'dinner', name: 'Leftovers' };
  expect(
    (await bea.api.post('/api/meal-plan/entries', { headers: { origin: baseURL ?? '' }, data: meal })).status(),
  ).toBe(201);
  const res = await bea.api.get('/api/me/export');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('application/gzip');
  expect(res.headers()['cache-control']).toBe('no-store');
  const parts = untar(Buffer.from(await res.body()));
  const manifest = JSON.parse(parts.get('manifest.json')?.toString() ?? '{}') as Record<string, unknown>;
  expect(manifest).toMatchObject({ format: 'tanoor-export', formatVersion: 1, owner: { name: 'Bea' }, recipes: 1 });
  const recipes = JSON.parse(parts.get('recipes.json')?.toString() ?? '[]') as {
    document: { name: string };
    jsonLd: { '@type': string };
  }[];
  expect(recipes.map((r) => r.document.name)).toEqual([name]);
  expect(recipes[0]?.jsonLd['@type']).toBe('Recipe');
  expect(parts.get('recipes.json')?.toString()).not.toContain(adminName);

  await test.step('the data page offers the export and passes axe', async () => {
    await page.goto('/settings/data');
    const link = page.getByRole('link', { name: 'Export my recipes' });
    await expect(link).toHaveAttribute('href', '/api/me/export');
    await expectNoAxeViolations(page, 'your data with the export section');
  });

  await test.step('the export imports into another account, once', async () => {
    const buffer = Buffer.from(await res.body());
    const choose = async (): Promise<void> => {
      await page
        .getByLabel('Export file', { exact: true })
        .setInputFiles({ name: 'tanoor-export.tar.gz', mimeType: 'application/gzip', buffer });
      await page.getByRole('button', { name: 'Import', exact: true }).click();
    };
    await choose();
    await expect(page.getByText('1 added, 0 updated, 0 left as they were.')).toBeVisible();
    await expect(page.getByRole('link', { name })).toBeVisible();
    await expect(page.getByText('Meals added to your plan: 1')).toBeVisible();
    await choose();
    await expect(page.getByText('0 added, 0 updated, 1 left as they were.')).toBeVisible();
    await expect(page.getByText('Meals already planned: 1')).toBeVisible();
    await expectNoAxeViolations(page, 'your data with an import result');
  });
});

test('@portability restoring a backup replaces the data and signs everyone out', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  await signIn(page, admin.email, admin.password);
  const before = await page.request.get('/api/admin/backup');
  expect(before.status()).toBe(200);
  const parts = untar(Buffer.from(await before.body()));
  const settings = JSON.parse(parts.get('data/instance_settings.json')?.toString() ?? '[]') as {
    instanceName: string;
  }[];
  const originalName = settings[0]?.instanceName ?? 'Tanoor';

  // Made after the backup: the restore must remove it.
  const lost = `Made after the backup ${Date.now()}`;
  expect((await page.request.post('/api/recipes', { data: recipe(lost) })).status()).toBe(201);

  // The backup with a different instance name, checksums kept consistent.
  const renamed = Buffer.from(JSON.stringify([{ ...settings[0], instanceName: 'Restored kitchen' }]));
  const manifest = JSON.parse(parts.get('manifest.json')?.toString() ?? '{}') as {
    tables: Record<string, { rows: number; sha256: string }>;
  };
  manifest.tables.instance_settings = { rows: 1, sha256: sha256(renamed) };
  const fixture = new Map<string, Buffer | string>(parts);
  fixture.set('manifest.json', JSON.stringify(manifest));
  fixture.set('data/instance_settings.json', renamed);

  await test.step('the panel asks for RESTORE and refuses a file that is not a backup', async () => {
    await page.goto('/admin/backup');
    await page
      .getByLabel('Backup file', { exact: true })
      .setInputFiles({ name: 'not-a-backup.tar.gz', mimeType: 'application/gzip', buffer: Buffer.from('nope') });
    await page.getByRole('button', { name: /Restore from this file/ }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog.getByRole('button', { name: 'Replace everything' })).toBeDisabled();
    await expectNoAxeViolations(page, 'restore confirmation');
    await dialog.getByLabel('Type RESTORE to confirm').fill('RESTORE');
    await dialog.getByRole('button', { name: 'Replace everything' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('nothing was changed');
    await expect(alert).toBeFocused();
  });

  await test.step('a valid backup replaces the data and ends the session', async () => {
    await page
      .getByLabel('Backup file', { exact: true })
      .setInputFiles({ name: 'fixture.tar.gz', mimeType: 'application/gzip', buffer: tarGz(fixture) });
    await page.getByRole('button', { name: /Restore from this file/ }).click();
    await page.getByRole('alertdialog').getByLabel('Type RESTORE to confirm').fill('RESTORE');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Replace everything' }).click();
    await expect(page).toHaveURL(/\/sign-in/, { timeout: 60_000 });
    expect((await page.request.get('/api/admin/instance')).status()).toBe(401);
  });

  await test.step('signing in again shows the restored data; put the name back', async () => {
    await signIn(page, admin.email, admin.password);
    const instance = (await (await page.request.get('/api/admin/instance')).json()) as { name: string };
    expect(instance.name).toBe('Restored kitchen');
    const names = ((await (await page.request.get('/api/recipes')).json()) as { items: { name: string }[] }).items.map(
      (r) => r.name,
    );
    expect(names).not.toContain(lost);
    const back = await page.request.patch('/api/admin/instance', {
      data: { name: originalName },
      headers: { origin: baseURL ?? '' },
    });
    expect(back.status()).toBe(200);
  });
});
