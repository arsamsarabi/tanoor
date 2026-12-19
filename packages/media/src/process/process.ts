// The image pipeline: what an upload becomes before it is stored, and the variants the worker makes.
// Uploads are hostile (apps/server/AGENTS.md §5): the header is checked before any pixels are decoded,
// and every output is re-encoded with no metadata, which drops EXIF (GPS included), XMP and IPTC.
import { ValidationError } from '@tanoor/core/errors';
import type { VariantKind } from '@tanoor/core/media';
import sharp, { type Metadata } from 'sharp';

/** Bump when the variant algorithm changes, so stored variants can be remade (ARCH §8.12). */
export const PIPELINE_VERSION = 2;
/** Larger photos are refused before decoding. 40 MP covers every current phone camera. */
export const MAX_INPUT_PIXELS = 40_000_000;
/** The stored original is scaled down to this on its long edge. */
export const MAX_EDGE = 3200;
export const VARIANT_WIDTHS: Readonly<Record<VariantKind, number>> = { thumb: 480, display: 1600 };

// Quality 90 is visually lossless for photos. The variants pages load use 75: on real food photos it is
// 23-35% smaller than 82 and looks the same at 100% (v2; v1 used 82).
const ORIGINAL_WEBP = { quality: 90, smartSubsample: true, effort: 4 } as const;
const VARIANT_WEBP = { quality: 75, smartSubsample: true, effort: 4 } as const;

export interface Encoded {
  data: Buffer;
  width: number;
  height: number;
}

export const UNSUPPORTED = 'Use a JPEG, PNG, WebP or AVIF photo.';
export const TOO_LARGE = `That photo is too large. Use one under ${MAX_INPUT_PIXELS / 1_000_000} megapixels.`;
export const UNREADABLE = "That photo couldn't be read. Try another file.";

// AVIF reads as heif with AV1 compression; HEIC (HEVC) is refused: sharp's prebuilt binaries can't decode it.
const accepted = (m: Metadata): boolean =>
  m.format === 'jpeg' || m.format === 'png' || m.format === 'webp' || (m.format === 'heif' && m.compression === 'av1');

async function header(bytes: Uint8Array): Promise<Metadata> {
  try {
    return await sharp(bytes).metadata();
  } catch {
    throw new ValidationError(UNSUPPORTED);
  }
}

/**
 * An upload made safe to store: format checked by content (not the declared type), size bounded,
 * turned upright, scaled to at most MAX_EDGE, and WebP with no metadata.
 * Throws ValidationError with a message for the person uploading.
 */
export async function normalise(bytes: Uint8Array): Promise<Encoded> {
  const meta = await header(bytes);
  if (!accepted(meta)) throw new ValidationError(UNSUPPORTED);
  if (!meta.width || !meta.height || meta.width * meta.height > MAX_INPUT_PIXELS) {
    throw new ValidationError(meta.width && meta.height ? TOO_LARGE : UNREADABLE);
  }
  try {
    const { data, info } = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, animated: false })
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp(ORIGINAL_WEBP)
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw new ValidationError(UNREADABLE);
  }
}

/** A variant of a stored original: `width` wide at most, never enlarged. Throws on a corrupt original. */
export async function variant(original: Uint8Array, kind: VariantKind): Promise<Encoded> {
  const { data, info } = await sharp(original, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize({ width: VARIANT_WIDTHS[kind], withoutEnlargement: true })
    .webp(VARIANT_WEBP)
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/**
 * A stored photo as a plain JPEG at most `edge` px on its long side, for places that cannot embed WebP
 * (the cookbook PDF). Transparency goes onto white. Throws on a corrupt image.
 */
export async function toJpeg(stored: Uint8Array, edge = 1100): Promise<Buffer> {
  return await sharp(stored, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
}
