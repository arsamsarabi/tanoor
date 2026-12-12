// Test helpers for the recipe API: a small valid recipe body and signed-in requests through the app.
import { repo } from '@tanoor/db';
import type { FreshDb } from '@tanoor/db/testing';
import { createApp } from '@/http';
import { testAuth } from './test-auth';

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
  /** Signs up (the first account is the admin; registration is then opened) and returns its cookie. */
  signUp: (name: string) => Promise<string>;
  call: (method: string, path: string, cookie?: string, body?: unknown) => Promise<Response>;
}

export function recipeApi(t: FreshDb, opts: { requireEmailVerification?: boolean } = {}): RecipeApi {
  const app = createApp({ ping: async () => {}, db: t.db, auth: testAuth(t.db), appUrl: origin, ...opts });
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
  return { app, signUp, call };
}
