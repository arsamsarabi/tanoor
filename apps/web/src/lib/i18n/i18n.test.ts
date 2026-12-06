import { expect, test } from 'bun:test';
import i18n from './i18n';

test('English strings load through i18next', () => {
  expect(i18n.language).toBe('en');
  expect(i18n.t('home.title')).toBe('Tanoor');
  expect(i18n.t('home.tagline')).toBe('Your recipes, ready to cook.');
});
