import { expect, test } from 'bun:test';
import { loadConfig } from './config';

const DATABASE_URL = 'postgres://tanoor:tanoor@localhost:5432/tanoor';

test('defaults fill in the optional settings', () => {
  expect(loadConfig({ DATABASE_URL })).toMatchObject({ DATABASE_URL, PORT: 3000 });
  expect(loadConfig({ DATABASE_URL }).TANOOR_WEB_DIR).toBeUndefined();
});

test('the port and web dir are read from the environment', () => {
  expect(loadConfig({ DATABASE_URL, PORT: '3100', TANOOR_WEB_DIR: 'apps/web/dist' })).toMatchObject({
    PORT: 3100,
    TANOOR_WEB_DIR: 'apps/web/dist',
  });
});

test('every problem is listed at once', () => {
  expect(() => loadConfig({ DATABASE_URL: 'not a url', PORT: '-1' })).toThrow(/DATABASE_URL[\s\S]*PORT/);
});

test('an empty PORT counts as unset', () => {
  expect(loadConfig({ DATABASE_URL, PORT: '' }).PORT).toBe(3000);
});

test('PORT above 65535 is rejected', () => {
  expect(() => loadConfig({ DATABASE_URL, PORT: '70000' })).toThrow(/PORT/);
});
