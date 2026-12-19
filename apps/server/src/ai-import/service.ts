// AI-assisted import: a person's text, link or photo becomes a Private draft recipe they review before
// anything is shared. It runs inside the request (the model answers in seconds), so no job or table is
// needed; the draft is saved like a web-page import, flagged "not checked yet". The model has no tools and
// its answer is validated before it is stored.
import { ValidationError } from '@tanoor/core/errors';
import { sourceUrl } from '@tanoor/core/import';
import { errorFields, log } from '@tanoor/core/log';
import { FetchError, type FetchOptions, fetchText } from '@tanoor/core/safe-fetch';
import { type Db, repo } from '@tanoor/db';
import { createLimiter } from '@/http/rate-limit';
import { draftFromAnswer } from './draft';
import { type AiContent, AiError, type AiProvider } from './provider';
import { MAX_PAGE_BYTES, pageText, photoContent, SYSTEM_PROMPT, sourceContent } from './source';

export interface AiImportDeps {
  /** The model call; absent means the feature is off. */
  complete: AiProvider;
  /** Per account, per minute. */
  perMinute?: number;
  /** Per account per 24 hours, and for the whole instance per 24 hours (0 = no cap). */
  userDaily: number;
  daily: number;
  fetchPage?: (address: string, options: FetchOptions) => Promise<string>;
}

export type AiInput =
  | { kind: 'text'; text: string }
  | { kind: 'link'; url: string }
  | { kind: 'photo'; bytes: Uint8Array };

/** Why no draft was made; each maps to one status and one message in the routes. */
export type AiFailure =
  | 'bad_input' // 400: the address or photo is not usable (message says how)
  | 'too_large' // 413
  | 'unreadable' // 422: the page could not be opened, or the model found no usable recipe
  | 'limit_minute' // 429
  | 'limit_user_day'
  | 'limit_day'
  | 'busy' // 429: one at a time per account
  | 'unavailable'; // 502: the provider is down, refused the key, or is overloaded

export type AiResult = { recipeId: string; recipeName: string } | { failure: AiFailure; message?: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const WHOLE_INSTANCE = 'instance';

export type AiImporter = (userId: string, input: AiInput) => Promise<AiResult>;

type Source = { content: AiContent[]; url: string | null } | { failure: AiFailure; message?: string };

/** Counters live in memory, like the other limiters: shortcut: a restart resets them, and a second API process would double them. */
export function createAiImporter(deps: AiImportDeps, db: Db, testHost?: string): AiImporter {
  const minute = createLimiter({ limit: deps.perMinute ?? 5, windowMs: 60_000 });
  const userDay = createLimiter({ limit: deps.userDaily || Number.MAX_SAFE_INTEGER, windowMs: DAY_MS });
  const day = createLimiter({ limit: deps.daily || Number.MAX_SAFE_INTEGER, windowMs: DAY_MS });
  const running = new Set<string>();

  async function sourceFor(input: AiInput): Promise<Source> {
    if (input.kind === 'text') return { content: sourceContent('text', input.text), url: null };
    if (input.kind === 'photo') {
      try {
        const content = await photoContent(input.bytes);
        return content ? { content, url: null } : { failure: 'too_large' };
      } catch (err) {
        if (err instanceof ValidationError) return { failure: 'bad_input', message: err.message };
        throw err;
      }
    }
    const url = sourceUrl(input.url);
    if (!url) return { failure: 'bad_input', message: 'Enter a web address that starts with http:// or https://.' };
    try {
      const html = await (deps.fetchPage ?? fetchText)(url, {
        accept: 'text/html,application/xhtml+xml,text/plain',
        maxBytes: MAX_PAGE_BYTES,
        testHost,
      });
      return { content: sourceContent('web page', pageText(html), url), url };
    } catch (err) {
      if (!(err instanceof FetchError)) throw err;
      log.info('ai import fetch refused', errorFields(err));
      return { failure: err.reason === 'too_large' ? 'too_large' : 'unreadable' };
    }
  }

  return async (userId: string, input: AiInput): Promise<AiResult> => {
    if (!minute.allow(userId)) return { failure: 'limit_minute' };
    if (deps.userDaily && !userDay.allow(userId)) return { failure: 'limit_user_day' };
    if (deps.daily && !day.allow(WHOLE_INSTANCE)) return { failure: 'limit_day' };
    if (running.has(userId)) return { failure: 'busy' };
    running.add(userId);
    try {
      const source = await sourceFor(input);
      if ('failure' in source) return source;
      let answer: string;
      try {
        answer = await deps.complete({ system: SYSTEM_PROMPT, content: source.content });
      } catch (err) {
        if (!(err instanceof AiError)) throw err;
        return { failure: err.reason === 'refused' || err.reason === 'invalid' ? 'unreadable' : 'unavailable' };
      }
      const draft = draftFromAnswer(answer);
      if ('failure' in draft) {
        log.info('ai import gave no draft', { userId, kind: input.kind, failure: draft.failure });
        return { failure: draft.failure === 'too_large' ? 'too_large' : 'unreadable' };
      }
      const { document, unverifiedFields, unparsedIngredientIds } = draft.recipe;
      const saved = await db.transaction((tx) =>
        repo.insertRecipeWithHistory(tx, userId, document, {
          isBasedOnUrl: source.url,
          unverifiedFields,
          unparsedIngredientIds,
        }),
      );
      log.info('ai import finished', { userId, kind: input.kind, recipeId: saved.id });
      return { recipeId: saved.id, recipeName: saved.name };
    } finally {
      running.delete(userId);
    }
  };
}
