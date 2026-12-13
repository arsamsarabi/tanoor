// The import job (ARCH §8): the states it moves through and what the API enqueues and the worker runs.

/** pending → processing → ready | failed. */
export const IMPORT_STATES = ['pending', 'processing', 'ready', 'failed'] as const;
export type ImportState = (typeof IMPORT_STATES)[number];

/**
 * Why an import failed. `unreachable` also covers refused (private) and unknown addresses, so an import
 * can't be used to find out what is on the operator's network.
 */
export const IMPORT_FAILURES = ['unreachable', 'too_large', 'no_recipe', 'video_unavailable'] as const;
export type ImportFailure = (typeof IMPORT_FAILURES)[number];

export const RECIPE_IMPORT_JOB = 'recipe.import';
export interface RecipeImportPayload {
  importId: string;
}
export const RECIPE_IMPORT_QUEUE: { retryLimit: number; retryDelay: number; retryBackoff: boolean } = {
  retryLimit: 2,
  retryDelay: 5,
  retryBackoff: true,
};

export const SOURCE_URL_MAX = 2000;

/** An http(s) address without a user name or password, normalised; null for anything else. */
export function sourceUrl(text: string): string | null {
  if (text.length > SOURCE_URL_MAX || !URL.canParse(text)) return null;
  const url = new URL(text);
  const web = url.protocol === 'http:' || url.protocol === 'https:';
  return web && !url.username && !url.password && url.href.length <= SOURCE_URL_MAX ? url.href : null;
}
