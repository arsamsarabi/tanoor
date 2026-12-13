import { expect, test } from 'bun:test';
import { needsConnection } from './connection';

test('writing, upload, history, settings and admin screens need a connection; reading ones do not', () => {
  for (const p of [
    '/recipes/new',
    '/recipes/import',
    '/recipes/abc/edit',
    '/recipes/abc/history',
    '/recipes/abc/history/3',
    '/admin/instance',
    '/settings/preferences',
  ]) {
    expect(needsConnection(p)).toBe(true);
  }
  for (const p of ['/', '/recipes', '/recipes/abc', '/recipes/abc/cook', '/offline', '/recipes/newish', '/convert']) {
    expect(needsConnection(p)).toBe(false);
  }
});
