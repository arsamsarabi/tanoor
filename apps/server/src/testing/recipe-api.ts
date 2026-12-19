// Test helpers for the recipe and media APIs: a small valid recipe body, signed-in requests through the
// app, photo uploads into a temporary folder, and the worker's part done in-process.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { storageKey, VARIANT_KINDS } from '@tanoor/core/media';
import { type Executor, repo } from '@tanoor/db';
import type { FreshDb } from '@tanoor/db/testing';
import { LocalStorage, PIPELINE_VERSION, variant } from '@tanoor/media';
import sharp from 'sharp';
import type { SendMail } from '@/email';
import { type AppDeps, createApp } from '@/http';
import { testAuth } from './test-auth';

/** A small JPEG photo, with a GPS position in its EXIF. */
export const jpegPhoto = (width = 120, height = 90): Promise<Buffer> =>
  sharp({ create: { width, height, channels: 3, background: '#b5652f' } })
    .jpeg()
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '51/1 30/1 0/1' } })
    .toBuffer();

const origin = 'http://localhost:3000';

/** A valid POST /recipes body. */
export const recipeBody = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  name: 'Lentil soup',
  description: null,
  image: null,
  gallery: [],
  recipeIngredient: [
    {
      name: null,
      items: [
        {
          id: crypto.randomUUID(),
          name: 'red lentils',
          quantity: { value: 1.5 },
          unitText: 'cups',
          preparation: 'rinsed',
          optional: false,
          alternatives: [],
        },
      ],
    },
  ],
  recipeInstructions: [{ name: null, itemListElement: [{ id: crypto.randomUUID(), text: 'Simmer.', image: null }] }],
  recipeYield: { value: 4, unitText: 'servings' },
  prepTime: 'PT10M',
  cookTime: 'PT20M',
  totalTime: null,
  recipeCuisine: null,
  suitableForDiet: ['VeganDiet'],
  allergens: [],
  difficulty: 'easy',
  notes: null,
  citation: null,
  additionalProperty: [],
  ...over,
});

export interface RecipeApi {
  app: ReturnType<typeof createApp>;
  /** Where uploads are stored. */
  storage: LocalStorage;
  /** Asset ids whose variants job was enqueued, in order. */
  enqueued: string[];
  /** Import ids whose job was enqueued, in order. */
  imports: string[];
  /** Makes the next enqueue throw, to check the upload rolls back with it. */
  failNextEnqueue: () => void;
  /** POST /media with one file; returns the response. */
  upload: (cookie: string, bytes: Uint8Array, name?: string, type?: string) => Promise<Response>;
  /** Uploads a photo and makes its variants as the worker would; returns the ready asset's id. */
  readyPhoto: (cookie: string) => Promise<string>;
  /** Signs up (the first account is the admin; registration is then opened) and returns its cookie. */
  signUp: (name: string) => Promise<string>;
  call: (method: string, path: string, cookie?: string, body?: unknown) => Promise<Response>;
}

export function recipeApi(
  t: FreshDb,
  opts: {
    requireEmailVerification?: boolean;
    sendMail?: SendMail;
    trustedProxy?: boolean;
    viewCounts?: { enabled: boolean; secret: string };
    apiTokens?: AppDeps['apiTokens'];
    rateLimit?: AppDeps['rateLimit'];
    mcpEnabled?: boolean;
    aiImport?: AppDeps['aiImport'];
  } = {},
): RecipeApi {
  const storage = new LocalStorage(mkdtempSync(join(tmpdir(), 'tanoor-api-media-')));
  const enqueued: string[] = [];
  let failEnqueue = false;
  const enqueueVariants = async (_tx: Executor, assetId: string): Promise<void> => {
    if (failEnqueue) {
      failEnqueue = false;
      throw new Error('queue unavailable');
    }
    enqueued.push(assetId);
  };
  const imports: string[] = [];
  const enqueueImport = async (_tx: Executor, importId: string): Promise<void> => {
    if (failEnqueue) {
      failEnqueue = false;
      throw new Error('queue unavailable');
    }
    imports.push(importId);
  };
  const app = createApp({
    enqueueImport,
    ping: async () => {},
    db: t.db,
    auth: testAuth(t.db, {
      sendMail: opts.sendMail,
      deleteFiles: async (keys: readonly string[]): Promise<void> => {
        for (const key of keys) await storage.delete(key);
      },
    }),
    appUrl: origin,
    media: { storage, enqueueVariants },
    ...opts,
  });
  const call = async (method: string, path: string, cookie = '', body?: unknown): Promise<Response> =>
    await app.request(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', origin, cookie },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
  const signUp = async (name: string): Promise<string> => {
    const res = await call('POST', '/auth/sign-up/email', '', {
      email: `${name}-${crypto.randomUUID()}@example.com`,
      password: 'correct horse battery',
      name,
    });
    await repo.updateInstanceSettings(t.db, { registration: 'open' });
    return res.headers.get('set-cookie')?.split(';')[0] ?? '';
  };
  const upload = async (
    cookie: string,
    bytes: Uint8Array,
    name = 'photo.jpg',
    type = 'image/jpeg',
  ): Promise<Response> => {
    const form = new FormData();
    form.append('file', new File([bytes as Uint8Array<ArrayBuffer>], name, { type }));
    return app.request('/api/media', { method: 'POST', headers: { origin, cookie }, body: form });
  };
  const readyPhoto = async (cookie: string): Promise<string> => {
    const { id } = (await (await upload(cookie, await jpegPhoto())).json()) as { id: string };
    const original = await storage.get(storageKey(id, 'original', PIPELINE_VERSION));
    if (!original) throw new Error('upload stored no original');
    for (const kind of VARIANT_KINDS) {
      const out = await variant(original, kind);
      const key = storageKey(id, kind, PIPELINE_VERSION);
      await storage.put(key, out.data);
      await repo.upsertVariant(t.db, {
        assetId: id,
        kind,
        storageKey: key,
        width: out.width,
        height: out.height,
        bytes: out.data.length,
        pipelineVersion: PIPELINE_VERSION,
      });
    }
    await repo.setAssetState(t.db, id, 'ready');
    return id;
  };
  return {
    app,
    signUp,
    call,
    storage,
    enqueued,
    imports,
    failNextEnqueue: (): void => {
      failEnqueue = true;
    },
    upload,
    readyPhoto,
  };
}
