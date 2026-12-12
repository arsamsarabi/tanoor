// Exports a crop of a chosen photo through a canvas: turned upright (the browser applies EXIF orientation),
// scaled to MAX_EDGE, and re-encoded, which also leaves its EXIF behind. WebP where the browser can encode
// it, else JPEG (Safari before 17). The server strips and re-encodes again; this keeps uploads small.
import { type Area, clampArea, exportSize } from '@/services';

const encode = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/** `area` null: the whole photo (the cropper hadn't reported a crop yet). */
export async function cropToBlob(file: Blob, area: Area | null): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const crop = clampArea(area ?? { x: 0, y: 0, width: bitmap.width, height: bitmap.height }, bitmap);
    const size = exportSize(crop);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d is unavailable');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, size.width, size.height);
    // A browser that can't encode WebP returns PNG instead, which would be needlessly large.
    const webp = await encode(canvas, 'image/webp', 0.92);
    if (webp?.type === 'image/webp') return webp;
    const jpeg = await encode(canvas, 'image/jpeg', 0.92);
    if (!jpeg) throw new Error('the crop could not be encoded');
    return jpeg;
  } finally {
    bitmap.close();
  }
}
