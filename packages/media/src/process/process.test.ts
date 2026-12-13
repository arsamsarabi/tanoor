import { expect, test } from 'bun:test';
import { ValidationError } from '@tanoor/core/errors';
import sharp, { type Sharp } from 'sharp';
import { MAX_EDGE, normalise, TOO_LARGE, UNSUPPORTED, variant } from './process';

// A photo-like test image: soft gradients, shapes and fine grain, which compress like a real photo
// (flat colour would flatter the encoder; pure noise would defeat any encoder).
async function photo(width: number, height: number): Promise<Sharp> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><radialGradient id="g" cx="40%" cy="40%" r="70%"><stop offset="0" stop-color="#f4d9a8"/>
    <stop offset="0.6" stop-color="#b5652f"/><stop offset="1" stop-color="#3b2414"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${width * 0.55}" cy="${height * 0.5}" r="${height * 0.3}" fill="#e8e2d5"/>
    <circle cx="${width * 0.55}" cy="${height * 0.5}" r="${height * 0.22}" fill="#c9922e"/>
    <ellipse cx="${width * 0.25}" cy="${height * 0.75}" rx="${width * 0.12}" ry="${height * 0.06}" fill="#5b7b3a"/>
  </svg>`;
  const base = await sharp(Buffer.from(svg)).raw().toBuffer({ resolveWithObject: true });
  const grain = await sharp({
    create: { width, height, channels: 3, background: '#000', noise: { type: 'gaussian', mean: 128, sigma: 6 } },
  })
    .raw()
    .toBuffer();
  const out = Buffer.from(base.data);
  const ch = base.info.channels;
  for (let p = 0; p < width * height; p++)
    for (let c = 0; c < 3; c++) {
      const i = p * ch + c;
      out[i] = Math.max(0, Math.min(255, (out[i] ?? 0) + (grain[p * 3 + c] ?? 128) - 128));
    }
  return sharp(out, { raw: { width, height, channels: ch } });
}

const gps = {
  IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '51/1 30/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '0/1 7/1 0/1' },
};

// Mean SSIM over 8×8 windows of the luma channel; 1 is identical.
async function ssim(a: Buffer, b: Buffer, width: number): Promise<number> {
  const grey = async (x: Buffer): Promise<Buffer> => sharp(x).resize({ width }).greyscale().raw().toBuffer();
  const [x, y] = [await grey(a), await grey(b)];
  const height = x.length / width;
  const [c1, c2] = [(0.01 * 255) ** 2, (0.03 * 255) ** 2];
  let sum = 0;
  let n = 0;
  for (let wy = 0; wy + 8 <= height; wy += 8)
    for (let wx = 0; wx + 8 <= width; wx += 8) {
      let [mx, my, vx, vy, cov] = [0, 0, 0, 0, 0];
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          const k = (wy + j) * width + wx + i;
          mx += x[k] ?? 0;
          my += y[k] ?? 0;
        }
      mx /= 64;
      my /= 64;
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          const k = (wy + j) * width + wx + i;
          const [dx, dy] = [(x[k] ?? 0) - mx, (y[k] ?? 0) - my];
          vx += dx * dx;
          vy += dy * dy;
          cov += dx * dy;
        }
      [vx, vy, cov] = [vx / 63, vy / 63, cov / 63];
      sum += ((2 * mx * my + c1) * (2 * cov + c2)) / ((mx * mx + my * my + c1) * (vx + vy + c2));
      n++;
    }
  return sum / n;
}

const refused = async (bytes: Uint8Array, message: string): Promise<void> => {
  const err = await normalise(bytes).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(ValidationError);
  expect((err as Error).message).toBe(message);
};

test('GPS and other metadata are gone, and the photo is turned upright', async () => {
  // Stored sideways (EXIF orientation 6: rotate 90° clockwise to view), with a GPS position.
  const jpeg = await (await photo(400, 300)).jpeg().withExif(gps).withMetadata({ orientation: 6 }).toBuffer();
  const before = await sharp(jpeg).metadata();
  // The GPS IFD pointer, tag 0x8825, little-endian in sharp's EXIF.
  expect(before.exif?.includes(Buffer.from([0x25, 0x88]))).toBe(true);
  const out = await normalise(jpeg);
  const after = await sharp(out.data).metadata();
  expect(after.format).toBe('webp');
  expect([after.exif, after.xmp, after.iptc, after.orientation]).toEqual([undefined, undefined, undefined, undefined]);
  expect([out.width, out.height]).toEqual([300, 400]);
});

test('PNG, WebP and AVIF are accepted', async () => {
  const img = await photo(64, 48);
  for (const bytes of [
    await img.clone().png().toBuffer(),
    await img.clone().webp().toBuffer(),
    await img.clone().avif().toBuffer(),
  ]) {
    expect((await normalise(bytes)).width).toBe(64);
  }
});

test('a GIF, an SVG and a text file are refused by their content', async () => {
  await refused(await (await photo(16, 16)).gif().toBuffer(), UNSUPPORTED);
  await refused(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'), UNSUPPORTED);
  await refused(Buffer.from('not a photo, whatever the .jpg says'), UNSUPPORTED);
});

test('a photo over 40 megapixels is refused from its header, before decoding', async () => {
  // A PNG that claims 8000×6000 in its header; the pixel data is never read.
  const png = await sharp({ create: { width: 8000, height: 6000, channels: 3, background: '#888' } })
    .png()
    .toBuffer();
  await refused(png, TOO_LARGE);
});

test('a phone photo is scaled, smaller and visibly the same', async () => {
  const jpeg = await (await photo(3264, 2448)).jpeg({ quality: 92 }).toBuffer();
  const out = await normalise(jpeg);
  expect(Math.max(out.width, out.height)).toBe(MAX_EDGE);
  expect(out.data.length).toBeLessThan(jpeg.length);
  expect(await ssim(jpeg, out.data, 800)).toBeGreaterThanOrEqual(0.98);
  const display = await variant(out.data, 'display');
  expect(display.width).toBe(1600);
  expect(display.data.length).toBeLessThan(400_000);
  // An 8 MP encode, compare and resize: more than the default 5 s on a slow CI runner.
}, 30_000);

test('variants never enlarge a small photo', async () => {
  const small = await normalise(await (await photo(300, 200)).png().toBuffer());
  expect((await variant(small.data, 'display')).width).toBe(300);
  expect((await variant(small.data, 'thumb')).width).toBe(300);
});

test('a corrupt original makes the variant throw', async () => {
  expect(variant(Buffer.from('corrupt'), 'thumb')).rejects.toThrow();
});
