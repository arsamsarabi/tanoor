import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const palettes = [
  { scheme: 'light', id: 'citron-light' },
  { scheme: 'dark', id: 'citron-dark' },
] as const;

// Pull requests scan Citron only (AXE_QUICK); pushes to main and local runs scan every family. Each palette's
// contrast is also unit-tested on every run (palettes.test.ts).
const otherPalettes =
  process.env.AXE_QUICK === 'true'
    ? []
    : ['ember', 'catppuccin', 'frappe', 'gruvbox'].flatMap((f) => [`${f}-light`, `${f}-dark`]);

/** Runs axe on the page as it is now, in the colour palettes above (the app follows the system scheme). */
export async function expectNoAxeViolations(page: Page, name: string): Promise<void> {
  for (const { scheme, id } of palettes) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(page.locator('html')).toHaveAttribute('data-palette', id);
    // Colours transition on palette change; axe must not read them half-way. A transition another one
    // replaces is cancelled, which rejects its `finished`: that one is over too, so settle rather than fail.
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const found = results.violations.map(
      (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
    );
    expect(found, `${name} in ${id}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });
  // The other families are a choice stored in the browser; set their palettes directly, so the tokens (not the picker) are what axe sees.
  for (const id of otherPalettes) {
    await page.evaluate((palette) => document.documentElement.setAttribute('data-palette', palette), id);
    // Transitions start at the next frame and last 150 ms: let them run, then settle any that remain.
    await page.waitForTimeout(300);
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    const found = results.violations.map(
      (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
    );
    expect(found, `${name} in ${id}`).toEqual([]);
  }
  await page.evaluate(() => document.documentElement.removeAttribute('data-palette'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
}
