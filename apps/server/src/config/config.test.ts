import { expect, test } from 'bun:test';
import { loadConfig } from './config';

const DATABASE_URL = 'postgres://tanoor:tanoor@localhost:5432/tanoor';
const base = {
  DATABASE_URL,
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  TANOOR_URL: 'http://localhost:3000',
};

test('defaults fill in the optional settings', () => {
  expect(loadConfig(base)).toMatchObject({ DATABASE_URL, PORT: 3000 });
  expect(loadConfig(base).TANOOR_WEB_DIR).toBeUndefined();
});

test('the port and web dir are read from the environment', () => {
  expect(loadConfig({ ...base, PORT: '3100', TANOOR_WEB_DIR: 'apps/web/dist' })).toMatchObject({
    PORT: 3100,
    TANOOR_WEB_DIR: 'apps/web/dist',
  });
});

test('every problem is listed at once', () => {
  expect(() => loadConfig({ ...base, DATABASE_URL: 'not a url', PORT: '-1' })).toThrow(/DATABASE_URL[\s\S]*PORT/);
});

test('an empty PORT counts as unset', () => {
  expect(loadConfig({ ...base, PORT: '' }).PORT).toBe(3000);
});

test('PORT above 65535 is rejected', () => {
  expect(() => loadConfig({ ...base, PORT: '70000' })).toThrow(/PORT/);
});

test('auth needs a 32-character secret and the public URL', () => {
  expect(() => loadConfig({ DATABASE_URL })).toThrow(/BETTER_AUTH_SECRET[\s\S]*TANOOR_URL/);
  expect(() => loadConfig({ ...base, BETTER_AUTH_SECRET: 'short' })).toThrow(/BETTER_AUTH_SECRET/);
});

test('without SMTP there is no email and no confirmation requirement', () => {
  const c = loadConfig(base);
  expect(c.smtp).toBeNull();
  expect(c.requireEmailVerification).toBe(false);
  expect(c.trustedProxy).toBe(false);
});

test('SMTP needs both the URL and the sender, and turns confirmation on by default', () => {
  expect(() => loadConfig({ ...base, TANOOR_SMTP_URL: 'smtp://mail:25' })).toThrow(/TANOOR_MAIL_FROM/);
  const c = loadConfig({ ...base, TANOOR_SMTP_URL: 'smtp://mail:25', TANOOR_MAIL_FROM: 'Tanoor <t@example.com>' });
  expect(c.smtp).toEqual({ url: 'smtp://mail:25', from: 'Tanoor <t@example.com>' });
  expect(c.requireEmailVerification).toBe(true);
});

test('Turnstile needs both keys, and is off without them', () => {
  expect(loadConfig(base).turnstile).toBeNull();
  expect(() => loadConfig({ ...base, TANOOR_TURNSTILE_SITE_KEY: 'site' })).toThrow(/TANOOR_TURNSTILE_SECRET_KEY/);
  const c = loadConfig({ ...base, TANOOR_TURNSTILE_SITE_KEY: 'site', TANOOR_TURNSTILE_SECRET_KEY: 'secret' });
  expect(c.turnstile).toEqual({ siteKey: 'site', secretKey: 'secret' });
});

test('requiring confirmation without SMTP is refused', () => {
  expect(() => loadConfig({ ...base, TANOOR_REQUIRE_EMAIL_VERIFICATION: 'true' })).toThrow(/needs email/);
});

test('an SMTP URL must be smtp:// or smtps://', () => {
  expect(() => loadConfig({ ...base, TANOOR_SMTP_URL: 'http://mail', TANOOR_MAIL_FROM: 'x' })).toThrow(/smtp/);
});

test('an SMTP URL needs a host', () => {
  expect(() => loadConfig({ ...base, TANOOR_SMTP_URL: 'smtp://', TANOOR_MAIL_FROM: 'x' })).toThrow(/TANOOR_SMTP_URL/);
});

test('TANOOR_URL must be http or https', () => {
  expect(() => loadConfig({ ...base, TANOOR_URL: 'javascript:alert(1)' })).toThrow(/TANOOR_URL/);
  expect(() => loadConfig({ ...base, TANOOR_URL: 'ftp://x' })).toThrow(/TANOOR_URL/);
  expect(loadConfig({ ...base, TANOOR_URL: 'https://recipes.example.com' }).TANOOR_URL).toBe(
    'https://recipes.example.com',
  );
});

test('a blank web dir counts as unset', () => {
  expect(loadConfig({ ...base, TANOOR_WEB_DIR: '' }).TANOOR_WEB_DIR).toBeUndefined();
});

test('a secret of spaces is refused', () => {
  expect(() => loadConfig({ ...base, BETTER_AUTH_SECRET: ' '.repeat(32) })).toThrow(/BETTER_AUTH_SECRET/);
});

test('a blank-looking mail sender is refused', () => {
  expect(() => loadConfig({ ...base, TANOOR_SMTP_URL: 'smtp://mail:25', TANOOR_MAIL_FROM: '   ' })).toThrow(
    /TANOOR_MAIL_FROM/,
  );
});

test('soft limits default to 100 accounts and 10 GB, and 0 switches one off', () => {
  expect(loadConfig(base).softLimits).toEqual({ users: 100, storageBytes: 10 * 1024 ** 3 });
  const env = { ...base, TANOOR_SOFT_LIMIT_USERS: '0', TANOOR_SOFT_LIMIT_STORAGE_GB: '0.5' };
  expect(loadConfig(env).softLimits).toEqual({ users: 0, storageBytes: 512 * 1024 ** 2 });
  expect(() => loadConfig({ ...base, TANOOR_SOFT_LIMIT_USERS: '-1' })).toThrow(/TANOOR_SOFT_LIMIT_USERS/);
});

test('request limits default to 600 signed in and 120 signed out; 0 turns one off; junk fails', () => {
  expect(loadConfig(base).rateLimit).toEqual({ user: 600, anon: 120 });
  expect(loadConfig({ ...base, TANOOR_RATE_LIMIT_USER: '50', TANOOR_RATE_LIMIT_ANON: '0' }).rateLimit).toEqual({
    user: 50,
    anon: 0,
  });
  expect(loadConfig({ ...base, TANOOR_RATE_LIMIT_USER: '' }).rateLimit.user).toBe(600);
  for (const bad of ['-1', 'many', '1.5'])
    expect(() => loadConfig({ ...base, TANOOR_RATE_LIMIT_ANON: bad })).toThrow(/TANOOR_RATE_LIMIT_ANON/);
});

test('API tokens are on by default with 120 a minute, 5,000 a day and a year at most; 0 turns a limit off; junk fails', () => {
  expect(loadConfig(base).apiTokens).toEqual({ enabled: true, maxDays: 365, limits: { minute: 120, day: 5000 } });
  const env = {
    ...base,
    TANOOR_API_TOKENS: 'false',
    TANOOR_TOKEN_RATE_LIMIT_MINUTE: '0',
    TANOOR_TOKEN_RATE_LIMIT_DAY: '10',
    TANOOR_TOKEN_MAX_DAYS: '30',
  };
  expect(loadConfig(env).apiTokens).toEqual({ enabled: false, maxDays: 30, limits: { minute: 0, day: 10 } });
  expect(loadConfig({ ...base, TANOOR_TOKEN_RATE_LIMIT_DAY: '' }).apiTokens.limits.day).toBe(5000);
  for (const name of ['TANOOR_TOKEN_RATE_LIMIT_MINUTE', 'TANOOR_TOKEN_RATE_LIMIT_DAY', 'TANOOR_TOKEN_MAX_DAYS'])
    for (const bad of ['-1', 'many', '1.5'])
      expect(() => loadConfig({ ...base, [name]: bad })).toThrow(new RegExp(name));
  expect(() => loadConfig({ ...base, TANOOR_TOKEN_MAX_DAYS: '0' })).toThrow(/TANOOR_TOKEN_MAX_DAYS/);
  expect(() => loadConfig({ ...base, TANOOR_API_TOKENS: 'maybe' })).toThrow(/TANOOR_API_TOKENS/);
});

test('passkeys are on by default, TANOOR_PASSKEYS=false turns them off, junk fails', () => {
  expect(loadConfig(base).passkeys).toBe(true);
  expect(loadConfig({ ...base, TANOOR_PASSKEYS: 'false' }).passkeys).toBe(false);
  expect(() => loadConfig({ ...base, TANOOR_PASSKEYS: 'maybe' })).toThrow(/TANOOR_PASSKEYS/);
});

test('Google and GitHub need both their id and secret, and are off without them', () => {
  expect(loadConfig(base).oauth).toEqual({});
  const google = { TANOOR_OAUTH_GOOGLE_CLIENT_ID: 'gid', TANOOR_OAUTH_GOOGLE_CLIENT_SECRET: 'gsecret' };
  expect(loadConfig({ ...base, ...google }).oauth).toEqual({ google: { clientId: 'gid', clientSecret: 'gsecret' } });
  // Compose passes unset variables through as empty strings.
  expect(
    loadConfig({ ...base, TANOOR_OAUTH_GITHUB_CLIENT_ID: '', TANOOR_OAUTH_GITHUB_CLIENT_SECRET: '' }).oauth,
  ).toEqual({});
  expect(() => loadConfig({ ...base, TANOOR_OAUTH_GOOGLE_CLIENT_ID: 'gid' })).toThrow(
    /TANOOR_OAUTH_GOOGLE_CLIENT_SECRET/,
  );
  expect(() => loadConfig({ ...base, TANOOR_OAUTH_GITHUB_CLIENT_SECRET: 's' })).toThrow(
    /TANOOR_OAUTH_GITHUB_CLIENT_ID/,
  );
  // The error names the variables, never their values.
  expect(() => loadConfig({ ...base, TANOOR_OAUTH_GITHUB_CLIENT_SECRET: 'topsecretvalue' })).not.toThrow(
    /topsecretvalue/,
  );
});

test('MCP is on by default, TANOOR_MCP=false turns it off, junk fails', () => {
  expect(loadConfig(base).mcp).toBe(true);
  expect(loadConfig({ ...base, TANOOR_MCP: 'false' }).mcp).toBe(false);
  expect(() => loadConfig({ ...base, TANOOR_MCP: 'maybe' })).toThrow(/TANOOR_MCP/);
});

test('AI import is off without a key, and its settings have defaults', () => {
  expect(loadConfig(base).ai).toBeNull();
  expect(loadConfig({ ...base, TANOOR_AI_API_KEY: '' }).ai).toBeNull();
  expect(loadConfig({ ...base, TANOOR_AI_API_KEY: 'k' }).ai).toEqual({
    apiKey: 'k',
    model: 'claude-sonnet-5-5',
    baseUrl: 'https://api.anthropic.com',
    userDaily: 20,
    daily: 500,
  });
  const env = { ...base, TANOOR_AI_API_KEY: 'k', TANOOR_AI_MODEL: 'm', TANOOR_AI_BASE_URL: 'http://gw:8080/' };
  expect(loadConfig({ ...env, TANOOR_AI_USER_DAILY_LIMIT: '0' }).ai).toMatchObject({
    model: 'm',
    baseUrl: 'http://gw:8080',
    userDaily: 0,
  });
  expect(() => loadConfig({ ...env, TANOOR_AI_DAILY_LIMIT: '-1' })).toThrow(/TANOOR_AI_DAILY_LIMIT/);
  // The error names the variables, never their values.
  expect(() => loadConfig({ ...env, TANOOR_AI_API_KEY: 'topsecretkey', TANOOR_AI_BASE_URL: 'nope' })).not.toThrow(
    /topsecretkey/,
  );
});
