import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const palettes = [
  { scheme: 'light', id: 'dusk-light' },
  { scheme: 'dark', id: 'dusk-dark' },
] as const;

/** Runs axe on the page as it is now, in each colour palette (the app follows the system scheme). */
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
  // Ember is a choice stored in the browser; set its palette directly, so the tokens (not the picker) are what axe sees.
  for (const id of ['ember-light', 'ember-dark']) {
    await page.evaluate((palette) => document.documentElement.setAttribute('data-palette', palette), id);
    // Transitions only start at the next frame, so wait one before settling them.
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(
              () => void Promise.allSettled(document.getAnimations().map((a) => a.finished)).then(() => done()),
            ),
          ),
        ),
    );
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
