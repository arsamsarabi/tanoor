import { afterEach, expect, test } from 'bun:test';
import type { Context } from 'hono';
import { clientIp } from './client-ip';

const request = (headers: Record<string, string>) =>
  ({ req: { header: (name: string) => headers[name.toLowerCase()] } }) as unknown as Context;
const both = { 'x-forwarded-for': '203.0.113.7, 172.20.0.40', 'cf-connecting-ip': '203.0.113.7' };

afterEach(() => {
  delete process.env.TANOOR_CLIENT_IP_HEADER;
});

test('a named header wins behind a trusted proxy', () => {
  expect(clientIp(request(both), true)).toBe('172.20.0.40');
  process.env.TANOOR_CLIENT_IP_HEADER = 'CF-Connecting-IP';
  expect(clientIp(request(both), true)).toBe('203.0.113.7');
  expect(clientIp(request({ 'x-forwarded-for': '192.0.2.1' }), true)).toBe('192.0.2.1');
});

test('headers are ignored without a trusted proxy', () => {
  process.env.TANOOR_CLIENT_IP_HEADER = 'CF-Connecting-IP';
  expect(clientIp(request(both), false)).toBe('local');
});
