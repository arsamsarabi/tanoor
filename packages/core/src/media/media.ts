// Media assets (ARCH §7.6, §8): the states an upload moves through, the files kept for it, and the
// jobs the API enqueues and the worker runs. Both sides import the job names and payloads from here.

/** pending → processing → ready | failed (ARCH §8.3). */
export const MEDIA_STATES = ['pending', 'processing', 'ready', 'failed'] as const;
export type MediaState = (typeof MEDIA_STATES)[number];

/** The stored upload (EXIF stripped, scaled) and the variants pages load. */
export const MEDIA_KINDS = ['original', 'thumb', 'display'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
/** The kinds anyone may read; the original stays on the server (export, reprocessing). */
export type VariantKind = Exclude<MediaKind, 'original'>;
export const VARIANT_KINDS: readonly VariantKind[] = ['thumb', 'display'];

/** Makes the variants of one asset. Payloads carry ids only (ARCH §8.2). */
export const MEDIA_VARIANTS_JOB = 'media.variants';
export interface MediaVariantsPayload {
  assetId: string;
}
/** Three attempts with backoff from 10 s (ARCH §8.5); created the same way by whichever side starts first. */
export const MEDIA_VARIANTS_QUEUE: { retryLimit: number; retryDelay: number; retryBackoff: boolean } = {
  retryLimit: 2,
  retryDelay: 10,
  retryBackoff: true,
};

/** Daily: deletes uploads never saved into a recipe, and photos of deleted recipes. */
export const MEDIA_SWEEP_JOB = 'media.sweep';
/** How long an unattached upload is kept: long enough for an editor left open. */
export const UNATTACHED_TTL_MS = 24 * 60 * 60 * 1000;

/** Where a kind is stored. Deterministic, so a retried job overwrites rather than duplicates. */
export const storageKey = (assetId: string, kind: MediaKind, pipelineVersion: number): string =>
  `${assetId}/${kind}-v${pipelineVersion}.webp`;
