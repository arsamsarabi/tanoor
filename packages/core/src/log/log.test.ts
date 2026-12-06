import { expect, test } from 'bun:test';
import { errorFields, formatLine } from './log';

test('a log line is one JSON object with time, level, message and fields', () => {
  const line = formatLine('info', 'api listening', { port: 3000 }, new Date('2026-12-06T10:00:00Z'));
  expect(JSON.parse(line)).toEqual({
    time: '2026-12-06T10:00:00.000Z',
    level: 'info',
    msg: 'api listening',
    port: 3000,
  });
});

test('errors keep their message and name; anything else becomes a string', () => {
  expect(errorFields(new TypeError('boom'))).toMatchObject({ error: 'boom', name: 'TypeError' });
  expect(errorFields('plain')).toEqual({ error: 'plain' });
});

test('query parameters are cut from error messages and stacks', () => {
  const err = new Error('Failed query: select 1\nparams: secret-token');
  err.stack = `Error: Failed query: select 1\nparams: secret-token\n    at foo (bar.ts:1:1)`;
  const out = JSON.stringify(errorFields(err));
  expect(out).not.toContain('secret-token');
  expect(out).toContain('at foo (bar.ts:1:1)');
});
