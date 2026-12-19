// The cookbook PDF: one GET that answers a file, so it uses fetch directly (the typed client reads JSON).
/** Most recipes the server puts in one cookbook (the same cap, so the picker stops there). */
export const COOKBOOK_MAX_RECIPES = 100;

export type CookbookSource =
  | { readonly kind: 'library' }
  | { readonly kind: 'collection'; readonly collectionId: string }
  | { readonly kind: 'recipes'; readonly ids: readonly string[] };

export interface CookbookRequest {
  readonly source: CookbookSource;
  readonly title: string;
  readonly photos: boolean;
  readonly notes: boolean;
  readonly size: 'A4' | 'LETTER';
}

/** The server's message for a refused cookbook (too many recipes, nothing found, slow down). */
export class CookbookError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'CookbookError';
  }
}

/** Whether the request can be sent: a title, and for a hand-picked list one to the cap. */
export const canMakeCookbook = (r: CookbookRequest): boolean =>
  r.title.trim() !== '' &&
  (r.source.kind === 'collection'
    ? r.source.collectionId !== ''
    : r.source.kind === 'recipes'
      ? r.source.ids.length > 0 && r.source.ids.length <= COOKBOOK_MAX_RECIPES
      : true);

export function cookbookUrl(r: CookbookRequest): string {
  const q = new URLSearchParams({
    title: r.title.trim(),
    photos: String(r.photos),
    notes: String(r.notes),
    size: r.size,
  });
  if (r.source.kind === 'collection') q.set('collection', r.source.collectionId);
  if (r.source.kind === 'recipes') for (const id of r.source.ids) q.append('recipe', id);
  return `/api/me/cookbook?${q}`;
}

export async function fetchCookbook(r: CookbookRequest): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch(cookbookUrl(r), { credentials: 'same-origin' });
  if (!res.ok) {
    const body = (await res.json().catch((): null => null)) as { error?: unknown } | null;
    throw new CookbookError(typeof body?.error === 'string' ? body.error : '', res.status);
  }
  const named = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '');
  return { blob: await res.blob(), filename: named?.[1] ?? 'tanoor-cookbook.pdf' };
}
