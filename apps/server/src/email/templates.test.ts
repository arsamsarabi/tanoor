import { describe, expect, test } from 'bun:test';
import { accountEmail } from './account-emails';
import { householdInviteEmail } from './household-emails';
import { pantryDigestEmail } from './pantry-emails';
import { escapeHtml } from './templates/layout';

const EVIL = `</title><script>alert(1)</script>"'&`;
const ctx = { instanceName: 'Nana & Co', appUrl: 'https://recipes.example.com' };
const link = 'https://recipes.example.com/api/auth/verify-email?token=t&callbackURL=%2Fverify-email';

const mails = {
  verify: accountEmail('verify', { name: 'Ada', email: 'ada@example.com' }, link, ctx),
  reset: accountEmail('reset', { name: 'Ada', email: 'ada@example.com' }, link, ctx),
  invite: householdInviteEmail(
    { to: 'bo@example.com', household: 'Home', inviter: 'Ada', url: link, code: 'ABCD-1234' },
    ctx,
  ),
};

describe.each(Object.entries(mails))('%s mail', (_kind, m) => {
  test('has a subject, html and a real text twin with the same link', () => {
    expect(m.subject.length).toBeGreaterThan(5);
    expect(m.html).toContain('<!doctype html>');
    expect(m.html).toContain(escapeHtml(link));
    expect(m.text).toContain(link);
    expect(m.text).not.toContain('<');
    expect(m.text).toContain('If it was not you, ignore it.');
    expect(m.text).toContain('Nana & Co');
  });

  test('loads nothing remote: the only http(s) URLs are anchors', () => {
    expect(m.html).not.toMatch(/<(img|link|script|iframe)\b/i);
    expect(m.html).not.toMatch(/url\(|@import|@font-face/i);
    const urls = [...m.html.matchAll(/https?:\/\/[^"'<\s]+/g)].map((x) => x[0]);
    expect(urls.length).toBeGreaterThan(0);
    for (const u of urls) expect(m.html).toMatch(new RegExp(`href="${u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  });
});

test('subjects are specific', () => {
  expect(mails.verify.subject).toBe('Confirm your email for Nana & Co');
  expect(mails.reset.subject).toBe('Reset your Nana & Co password');
  expect(mails.invite.subject).toBe('Join “Home” on Nana & Co');
});

test('every interpolated value is inert in the html', () => {
  const evilCtx = { instanceName: EVIL, appUrl: 'https://r.example.com/"><script>' };
  const out = [
    accountEmail('verify', { name: EVIL, email: 'a@b.c' }, 'https://r.example.com/v?a=1&b="2"', evilCtx),
    accountEmail('reset', { name: EVIL, email: 'a@b.c' }, 'https://r.example.com/r', evilCtx),
    householdInviteEmail(
      { to: 'a@b.c', household: EVIL, inviter: EVIL, url: 'https://r.example.com/j', code: EVIL },
      evilCtx,
    ),
  ];
  for (const m of out) {
    expect(m.html).not.toContain('<script>');
    expect(m.html).not.toContain('alert(1)</script>');
    expect(m.html.match(/<\/title>/g)?.length).toBe(1);
    expect(m.html).toContain('&lt;script&gt;');
  }
  expect(out[0]?.html).toContain('a=1&amp;b=&quot;2&quot;');
});

test('names are cut to one line', () => {
  const m = householdInviteEmail(
    { to: 'a@b.c', household: 'Home\nFake line', inviter: 'Ada\r\nBo', url: 'https://r.example.com/j', code: 'X' },
    ctx,
  );
  expect(m.subject).toBe('Join “Home Fake line” on Nana & Co');
  expect(m.text).not.toContain('Ada\r\nBo');
});

describe('pantry digest mail', () => {
  const digest = pantryDigestEmail(
    {
      to: 'ann@example.com',
      name: 'Ann',
      today: '2027-01-01',
      items: [
        { name: EVIL, expires: '2027-01-01', location: 'fridge', owner: null },
        { name: 'Milk\nBcc: x', expires: '2027-01-02', location: null, owner: 'Bo' },
        ...Array.from({ length: 45 }, () => ({ name: 'Rice', expires: '2027-01-04', location: null, owner: null })),
      ],
    },
    ctx,
  );

  test('counts, escapes item text, keeps names on one line and caps the list', () => {
    expect(digest.subject).toBe('47 pantry items are about to expire on Nana & Co');
    expect(digest.html).not.toContain('<script>');
    expect(digest.text).toContain('today (2027-01-01), fridge');
    expect(digest.text).toContain('tomorrow (2027-01-02)');
    expect(digest.text).toContain('Milk Bcc: x');
    expect(digest.text).toContain('in 3 days (2027-01-04)');
    expect(digest.text).toContain('And 7 more.');
    expect(digest.text).toContain('https://recipes.example.com/shopping/pantry');
  });
});
