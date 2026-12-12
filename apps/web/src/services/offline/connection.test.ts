import { expect, test } from 'bun:test';
import { formatBytes, needsConnection } from './connection';

test('writing, upload, history, settings and admin screens need a connection; reading ones do not', () => {
  for (const p of [
    '/recipes/new',
    '/recipes/abc/edit',
    '/recipes/abc/history',
    '/recipes/abc/history/3',
    '/admin/instance',
    '/settings/preferences',
  ]) {
    expect(needsConnection(p)).toBe(true);
  }
  for (const p of ['/', '/recipes', '/recipes/abc', '/recipes/abc/cook', '/offline', '/recipes/newish']) {
    expect(needsConnection(p)).toBe(false);
  }
});

test('formatBytes', () => {
  expect(formatBytes(512)).toBe('512 B');
  expect(formatBytes(1536)).toBe('1.5 KB');
  expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB');
  expect(formatBytes(50 * 1024 * 1024)).toBe('50 MB');
});
