// Which requests are not a person reading a page. A view counts only for a person, so crawlers, link-preview
// fetchers and scripts are left out. A list can't be complete: the dedupe and the browser-only beacon do the rest.

const NOT_A_PERSON =
  /bot|crawl|spider|slurp|preview|fetch|scrape|monitor|uptime|lighthouse|headless|python|curl|wget|java\/|go-http|okhttp|axios|node|facebookexternalhit|whatsapp|telegram|discord|slack|skype|embedly|quora|pinterest|vkshare|bing|yandex|baidu|duckduck|ahrefs|semrush|mj12|dotbot|petalbot/i;

/** True for an empty or missing user agent, a known automated one, or a request that says it is only a prefetch. */
export function isAutomated(userAgent: string | undefined, purpose?: string | undefined): boolean {
  if (purpose && /prefetch|prerender/i.test(purpose)) return true;
  const ua = userAgent?.trim();
  return !ua || NOT_A_PERSON.test(ua);
}
