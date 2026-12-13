// One import: fetch the page (or YouTube's oEmbed answer), map it and save the draft. Safe to run twice:
// the recipe and the `ready` state commit together under a lock on the import's row, so a job makes at
// most one recipe, and a failure makes none.
import {
  type ImportedRecipe,
  type ImportFailure,
  recipeFromJsonLd,
  youtubeOembedUrl,
  youtubeRecipe,
  youtubeWatchUrl,
} from '@tanoor/core/import';
import { errorFields, log } from '@tanoor/core/log';
import { documentProblems, type RecipeDocument } from '@tanoor/core/recipes';
import { type Db, type Executor, repo } from '@tanoor/db';
import { FetchError, type FetchOptions, fetchText } from '../import/fetch';

export interface ImportDeps {
  db: Db;
  testHost?: string | undefined;
  fetchText?: (address: string, options: FetchOptions) => Promise<string>;
}

/** Keeps a draft within what the editor can save again (the API takes 256 KB). */
const MAX_DOCUMENT_BYTES = 200 * 1024;

/** The text of every JSON-LD block in the page. */
export function jsonLdBlocks(html: string): string[] {
  const blocks: string[] = [];
  let open = false;
  new HTMLRewriter()
    .on('script', {
      element(el: HTMLRewriterTypes.Element): void {
        open = el.getAttribute('type')?.trim().toLowerCase() === 'application/ld+json';
        if (open) blocks.push('');
      },
      text(chunk: HTMLRewriterTypes.Text): void {
        if (open) blocks[blocks.length - 1] += chunk.text;
      },
    })
    .transform(html);
  return blocks;
}

/**
 * The notes of a WP Recipe Maker card, a line per paragraph; '' when the page has none. Its JSON-LD leaves
 * them out, though ingredients and steps point at them ("Note 2").
 */
export function pluginNotes(html: string): string {
  let cards = 0;
  let inside = false;
  let text = '';
  new HTMLRewriter()
    .on('.wprm-recipe-notes', {
      element(el: HTMLRewriterTypes.Element): void {
        cards += 1;
        // A page can print the card twice: the first is enough.
        if (cards > 1) return;
        inside = true;
        el.onEndTag(() => {
          inside = false;
        });
      },
      text(chunk: HTMLRewriterTypes.Text): void {
        // Line breaks in the source are layout, not paragraphs.
        if (inside) text += chunk.text.replace(/\s+/g, ' ');
      },
    })
    .on(
      '.wprm-recipe-notes br, .wprm-recipe-notes p, .wprm-recipe-notes li, .wprm-recipe-notes div, .wprm-recipe-notes span[style*="block"]',
      {
        element(): void {
          if (inside) text += '<br>';
        },
      },
    )
    .transform(html);
  return text;
}

/** Undefined for an answer that isn't JSON, such as an HTML error page: retrying wouldn't change it. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** A last check before insert: a number JSON can't hold, or a broken shape, would make a row nobody can save. */
export function isSound(document: RecipeDocument): boolean {
  let finite = true;
  JSON.stringify(document, (_key, value: unknown) => {
    if (typeof value === 'number' && !Number.isFinite(value)) finite = false;
    return value;
  });
  return finite && documentProblems(document).length === 0;
}

type Outcome = { recipe: ImportedRecipe; url: string } | { failure: ImportFailure };

async function load(deps: ImportDeps, url: string): Promise<Outcome> {
  const get = deps.fetchText ?? fetchText;
  const video = youtubeWatchUrl(url);
  try {
    if (video) {
      const answer = await get(youtubeOembedUrl(video), { accept: 'application/json', testHost: deps.testHost });
      const recipe = youtubeRecipe(parseJson(answer));
      return recipe ? { recipe, url: video } : { failure: 'video_unavailable' };
    }
    const html = await get(url, { accept: 'text/html,application/xhtml+xml', testHost: deps.testHost });
    const recipe = recipeFromJsonLd(jsonLdBlocks(html), () => crypto.randomUUID(), pluginNotes(html));
    if (!recipe || !isSound(recipe.document)) return { failure: 'no_recipe' };
    return Buffer.byteLength(JSON.stringify(recipe.document)) > MAX_DOCUMENT_BYTES
      ? { failure: 'too_large' }
      : { recipe, url };
  } catch (err) {
    if (!(err instanceof FetchError) || err.transient) throw err;
    log.info('import fetch refused', errorFields(err));
    if (err.reason === 'too_large') return { failure: 'too_large' };
    return { failure: video && err.reason === 'status' ? 'video_unavailable' : 'unreachable' };
  }
}

/** Runs `write` under the row's lock, unless another delivery has already finished this import. */
async function finish(db: Db, id: string, write: (tx: Executor, row: repo.ImportRow) => Promise<void>): Promise<void> {
  await db.transaction(async (tx) => {
    const row = await repo.lockImport(tx, id);
    if (row && (row.state === 'pending' || row.state === 'processing')) await write(tx, row);
  });
}

export async function importRecipe(deps: ImportDeps, importId: string, lastAttempt: boolean): Promise<void> {
  const row = await repo.findImport(deps.db, importId);
  if (!row || row.state === 'ready' || row.state === 'failed') return;
  await finish(deps.db, importId, (tx) => repo.setImport(tx, importId, { state: 'processing' }));
  try {
    const outcome = await load(deps, row.url);
    await finish(deps.db, importId, async (tx, locked) => {
      if ('failure' in outcome) {
        await repo.setImport(tx, importId, { state: 'failed', failure: outcome.failure });
        return;
      }
      const { document, unverifiedFields, unparsedIngredientIds } = outcome.recipe;
      const saved = await repo.insertRecipeWithHistory(tx, locked.ownerUserId, document, {
        isBasedOnUrl: outcome.url,
        unverifiedFields,
        unparsedIngredientIds,
      });
      await repo.setImport(tx, importId, { state: 'ready', recipeId: saved.id });
    });
    log.info('import finished', { importId, failure: 'failure' in outcome ? outcome.failure : null });
  } catch (err) {
    log.warn('import attempt failed', { importId, ...errorFields(err) });
    if (!lastAttempt) throw err;
    await finish(deps.db, importId, (tx) => repo.setImport(tx, importId, { state: 'failed', failure: 'unreachable' }));
  }
}
