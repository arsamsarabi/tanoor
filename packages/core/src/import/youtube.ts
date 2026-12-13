// YouTube links. The only route used is the official oEmbed endpoint: no API key, no scraping of the
// watch page, no transcripts. It gives a title, the channel and a thumbnail; the cook writes the recipe.
import { RECIPE_LIMITS } from '../recipes';
import { clean, emptyDocument, type ImportedRecipe, pieces } from './recipe';

const ID = /^[\w-]{11}$/;

/** The video's canonical watch URL, or null when the address is not a YouTube video. */
export function youtubeWatchUrl(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null | undefined;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host === 'youtube.com') {
    const [, first, second] = url.pathname.split('/');
    id = first === 'watch' ? url.searchParams.get('v') : first === 'shorts' || first === 'live' ? second : null;
  }
  return id && ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}

export const youtubeOembedUrl = (watchUrl: string): string =>
  `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`;

/** A draft from an oEmbed answer (untrusted), or null when it has no title. */
export function youtubeRecipe(oembed: unknown): ImportedRecipe | null {
  const o = typeof oembed === 'object' && oembed !== null ? (oembed as Record<string, unknown>) : {};
  const title = clean(o.title);
  if (!title) return null;
  const channel = clean(o.author_name);
  return {
    document: {
      ...emptyDocument(title),
      citation: channel ? (pieces(`${channel} (YouTube)`.replace(/\n/g, ' '), RECIPE_LIMITS.name)[0] ?? null) : null,
    },
    // Ingredients and method stay unverified until the cook has written them.
    unverifiedFields: ['name', ...(channel ? ['citation' as const] : []), 'recipeIngredient', 'recipeInstructions'],
    unparsedIngredientIds: [],
  };
}
