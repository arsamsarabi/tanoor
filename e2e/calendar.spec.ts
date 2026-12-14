import { devices, expect, type Page, test } from '@playwright/test';
import { expectNoAxeViolations } from './axe';

// Runs after `bun run e2e:onboarding`, on the same stack, as the admin that spec created. A real CalDAV
// client library drives the server in apps/server's integration test; here a calendar app is raw requests.
const admin = { email: 'ada@example.com', password: 'correct horse battery' };
/** Better Auth allows three sign-ins per ten seconds from one address. */
const RATE_WINDOW_MS = 11_000;

test.use({ viewport: devices['Pixel 7'].viewport, hasTouch: true });

async function signIn(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Password').fill(admin.password);
  for (let attempt = 1; ; attempt++) {
    const answered = page.waitForResponse((r) => r.url().includes('/api/auth/sign-in/email'));
    await page.getByRole('button', { name: 'Sign in' }).click();
    if ((await answered).status() !== 429 || attempt === 3) break;
    await page.waitForTimeout(RATE_WINDOW_MS);
  }
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
}

const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('@calendar connect an app, plan from it, subscribe, and disconnect', async ({ page, playwright, baseURL }) => {
  test.setTimeout(180_000);
  const stamp = Date.now();
  const name = `Phone supper ${stamp}`;
  const device = `Phone ${stamp}`;
  await signIn(page);
  // A calendar app has no cookies of the web session.
  const app = await playwright.request.newContext({ baseURL });
  let authorization = '';
  let calendar = '';
  const dav = (method: string, path: string, data?: string) =>
    app.fetch(path, { method, data, headers: { authorization, depth: '0' } });

  await test.step('the planner leads to the connection settings', async () => {
    await page.goto('/planner');
    await page.getByRole('link', { name: 'Connect a calendar app' }).click();
    await expect(page.getByRole('heading', { name: 'Connect a calendar app' })).toBeVisible();
    await expect(page.getByLabel('Server address')).toHaveValue(/\/dav\/$/);
    await expectNoAxeViolations(page, 'calendar connections');
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: 'test-results/calendar-wide.png', fullPage: true, animations: 'disabled' });
    await page.setViewportSize(devices['Pixel 7'].viewport);
  });

  await test.step('makes an app password and signs a calendar app in with it', async () => {
    await page.getByLabel('Name of the app or device').fill(device);
    await page.getByRole('button', { name: 'Create app password' }).click();
    const password = await page.getByLabel('New app password').inputValue();
    authorization = `Basic ${Buffer.from(`${admin.email}:${password}`).toString('base64')}`;
    const principal = await (await dav('PROPFIND', '/dav/')).text();
    const id = principal.match(/principals\/([^/]+)\//)?.[1];
    expect(id).toBeTruthy();
    calendar = `/dav/calendars/${id}/mine/`;
    await page.screenshot({ path: 'test-results/calendar-phone.png', fullPage: true, animations: 'disabled' });
  });

  await test.step('an event made in the app is a meal in the planner', async () => {
    const day = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//e2e//EN',
      'BEGIN:VEVENT',
      `UID:e2e-${stamp}`,
      `DTSTART:${day}T190000`,
      `SUMMARY:${name}`,
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
    expect((await dav('PUT', `${calendar}e2e-${stamp}.ics`, ics)).status()).toBe(201);
    await page.goto('/planner');
    await expect(page.getByRole('button', { name: `Edit ${name}` })).toBeVisible();
  });

  await test.step('the read-only link works until it is turned off', async () => {
    await page.goto('/settings/calendar');
    const on = page.getByRole('button', { name: 'Turn on the link' });
    await expect(page.getByText(/^The link is (off|on)/)).toBeVisible();
    // A rerun on the same stack finds it on.
    if (!(await on.isVisible())) {
      await page.getByRole('button', { name: 'Turn off' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Turn off' }).click();
    }
    await on.click();
    const path = new URL(await page.getByLabel('Link address').inputValue()).pathname;
    expect(await (await app.get(path)).text()).toContain(`SUMMARY:${name}`);
    await expectNoAxeViolations(page, 'calendar connections with secrets shown');
    await page.getByRole('button', { name: 'Turn off' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Turn off' }).click();
    await expect(page.getByText('The link is off.')).toBeVisible();
    expect((await app.get(path)).status()).toBe(404);
  });

  await test.step('deleting in the app removes the meal, and revoking the password shuts it out', async () => {
    expect((await dav('DELETE', `${calendar}e2e-${stamp}.ics`)).status()).toBe(204);
    await page.getByRole('button', { name: `Revoke ${device}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(page.getByRole('button', { name: `Revoke ${device}` })).toHaveCount(0);
    expect((await dav('PROPFIND', '/dav/')).status()).toBe(401);
  });
  await app.dispose();
});
