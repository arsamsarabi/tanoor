import { expect, test } from 'bun:test';
import { accountEmail } from './account-emails';

const user = { name: 'Ada <script>', email: 'ada@example.com' };

test('the confirmation email links to the address and escapes the name in HTML', () => {
  const m = accountEmail('verify', user, 'https://r.example.com/api/auth/verify-email?token=t');
  expect(m.to).toBe('ada@example.com');
  expect(m.subject).toBe('Confirm your email for Tanoor');
  expect(m.text).toContain('https://r.example.com/api/auth/verify-email?token=t');
  expect(m.html).toContain('Ada &lt;script&gt;');
  expect(m.html).not.toContain('<script>');
});

test('the reset email says the link expires in an hour', () => {
  const m = accountEmail('reset', user, 'https://r.example.com/reset');
  expect(m.subject).toBe('Reset your Tanoor password');
  expect(m.text).toContain('1 hour');
  expect(m.text).toContain("If you didn't ask");
});

test('a link with & and a quote is escaped in the href', () => {
  const m = accountEmail('verify', user, 'https://r.example.com/v?a=1&b="2"');
  expect(m.html).toContain('a=1&amp;b=&quot;2&quot;');
  expect(m.html).not.toContain('b="2"');
});
