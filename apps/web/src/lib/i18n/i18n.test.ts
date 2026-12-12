import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import i18n from './i18n';
import en from './locales/en.json';

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name) &&
      entry.name !== 'routeTree.gen.ts'
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

function getNestedValue(obj: Record<string, unknown>, key: string): unknown {
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in acc) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, obj);
}

test('English strings load through i18next', () => {
  expect(i18n.language).toBe('en');
  expect(i18n.t('explore.title')).toBe('Explore');
  expect(i18n.t('organisation.favourite.add')).toBe('Add to favourites');
});

test('every translation key used in the web app exists in en.json', () => {
  const webSrcDir = resolve(import.meta.dir, '../..');
  const files = collectSourceFiles(webSrcDir);
  const keyPattern = /(?:\bi18n\.t|\bt)\(\s*(['"])([^'"]+)\1/g;
  const usedKeys = new Set<string>();

  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    for (const match of content.matchAll(keyPattern)) {
      if (match[2]) usedKeys.add(match[2]);
    }
  }

  expect(usedKeys.size).toBeGreaterThan(0);

  const missingKeys = [...usedKeys].filter((key) => typeof getNestedValue(en, key) !== 'string');
  expect(missingKeys).toEqual([]);
});
