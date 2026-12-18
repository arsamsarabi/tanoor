import { describe, expect, it } from 'bun:test';
import { isAutomated } from './bots';

const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SAFARI_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';

describe('isAutomated', () => {
  it('lets ordinary browsers through', () => {
    for (const ua of [CHROME, SAFARI_IOS, FIREFOX]) expect(isAutomated(ua)).toBe(false);
  });

  it('refuses crawlers, link previews, scripts and headless browsers', () => {
    for (const ua of [
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'facebookexternalhit/1.1',
      'Slackbot-LinkExpanding 1.0',
      'WhatsApp/2.23.20.0',
      'curl/8.4.0',
      'python-requests/2.31.0',
      'Mozilla/5.0 HeadlessChrome/120.0.0.0 Safari/537.36',
    ]) {
      expect(isAutomated(ua)).toBe(true);
    }
  });

  it('refuses a missing or empty user agent', () => {
    expect(isAutomated(undefined)).toBe(true);
    expect(isAutomated('   ')).toBe(true);
  });

  it('refuses a prefetch even from a real browser', () => {
    expect(isAutomated(CHROME, 'prefetch')).toBe(true);
    expect(isAutomated(CHROME, 'prerender')).toBe(true);
  });
});
