// REST routes for the signed-in cook's profile, dietary preferences and welcome flag. Thin: the repository
// holds the rows and the only rule here is that a photo must be your own, so there is no service.
import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import { type Db, repo } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { PHOTO_UNAVAILABLE } from '@/recipes/recipes-service';
import { ExploreShow, Onboarding, PantryReminders, Preferences, Profile, ProfilePatch } from './schemas';

export const HANDLE_TAKEN = 'That address is already taken.';
export const HANDLE_NEEDED = 'Choose an address before turning your page on.';

const tags: string[] = ['Preferences'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;

const r = {
  getProfile: createRoute({
    method: 'get',
    path: '/me/profile',
    operationId: 'getProfile',
    tags,
    summary: 'Your name, bio and photo',
    responses: { 200: jsonContent(Profile, 'Your profile'), ...signedIn },
  }),
  patchProfile: createRoute({
    method: 'patch',
    path: '/me/profile',
    operationId: 'saveProfile',
    tags,
    summary: 'Change your name, bio or photo',
    request: jsonBody(ProfilePatch),
    responses: {
      200: jsonContent(Profile, 'Your profile'),
      400: errors[400],
      ...signedIn,
      409: errors[409],
      413: errors[413],
    },
  }),
  get: createRoute({
    method: 'get',
    path: '/me/preferences',
    operationId: 'getPreferences',
    tags,
    summary: 'Your diets and allergens; empty until saved',
    responses: { 200: jsonContent(Preferences, 'Your preferences'), ...signedIn },
  }),
  put: createRoute({
    method: 'put',
    path: '/me/preferences',
    operationId: 'savePreferences',
    tags,
    summary: 'Save your diets and allergens',
    request: jsonBody(Preferences),
    responses: { 200: jsonContent(Preferences, 'Your preferences'), 400: errors[400], ...signedIn, 413: errors[413] },
  }),
  getExploreShow: createRoute({
    method: 'get',
    path: '/me/explore-show',
    operationId: 'getExploreShow',
    tags,
    summary: 'Which cooks Explore lists for you; Everyone until you pick another',
    responses: { 200: jsonContent(ExploreShow, 'Your Show choice'), ...signedIn },
  }),
  putExploreShow: createRoute({
    method: 'put',
    path: '/me/explore-show',
    operationId: 'saveExploreShow',
    tags,
    summary: 'Save which cooks Explore lists for you',
    request: jsonBody(ExploreShow),
    responses: { 200: jsonContent(ExploreShow, 'Your Show choice'), 400: errors[400], ...signedIn, 413: errors[413] },
  }),
  getPantryReminders: createRoute({
    method: 'get',
    path: '/me/pantry-reminders',
    operationId: 'getPantryReminders',
    tags,
    summary: 'How many days before a pantry item expires you are emailed; null when off',
    responses: { 200: jsonContent(PantryReminders, 'Your reminder setting'), ...signedIn },
  }),
  putPantryReminders: createRoute({
    method: 'put',
    path: '/me/pantry-reminders',
    operationId: 'savePantryReminders',
    tags,
    summary: 'Turn the daily pantry expiry email on with a lead time, or off with null',
    request: jsonBody(PantryReminders),
    responses: {
      200: jsonContent(PantryReminders, 'Your reminder setting'),
      400: errors[400],
      ...signedIn,
      413: errors[413],
    },
  }),
  getOnboarding: createRoute({
    method: 'get',
    path: '/me/onboarding',
    operationId: 'getOnboarding',
    tags,
    summary: 'Whether you have finished or skipped the welcome',
    responses: { 200: jsonContent(Onboarding, 'Your welcome state'), ...signedIn },
  }),
  putOnboarding: createRoute({
    method: 'put',
    path: '/me/onboarding',
    operationId: 'saveOnboarding',
    tags,
    summary: 'Mark the welcome as finished or skipped',
    request: jsonBody(Onboarding),
    responses: { 200: jsonContent(Onboarding, 'Your welcome state'), 400: errors[400], ...signedIn, 413: errors[413] },
  }),
};

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function preferencesApi(deps?: {
  db: Db;
  auth: Auth;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  for (const path of ['/me/preferences', '/me/explore-show', '/me/pantry-reminders', '/me/onboarding', '/me/profile']) {
    app.use(path, requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) }));
    app.put(path, writeLimit);
    app.patch(path, writeLimit);
  }
  const db = (): Db => {
    if (!deps) throw new Error('preference routes ran without a database');
    return deps.db;
  };
  const profile = async (userId: string): Promise<repo.Profile> => {
    const found = await repo.findProfile(db(), userId);
    if (!found) throw new Error('signed in without an account row');
    return found;
  };
  return app
    .openapi(r.getProfile, async (c) => c.json(await profile(c.var.userId), 200))
    .openapi(r.patchProfile, async (c) => {
      const patch = c.req.valid('json');
      if (patch.image) {
        const asset = await repo.findAsset(db(), patch.image);
        if (asset?.ownerUserId !== c.var.userId) return c.json({ error: PHOTO_UNAVAILABLE }, 400);
      }
      const before = await profile(c.var.userId);
      const after = { ...before, ...patch };
      // A page with no address has nowhere to live.
      if (after.profilePublic && !after.handle) return c.json({ error: HANDLE_NEEDED }, 400);
      if ((await repo.updateProfile(db(), c.var.userId, patch)) === 'handle-taken') {
        return c.json({ error: HANDLE_TAKEN }, 409);
      }
      return c.json(await profile(c.var.userId), 200);
    })
    .openapi(r.get, async (c) => c.json(await repo.findPreferences(db(), c.var.userId), 200))
    .openapi(r.put, async (c) => {
      const { suitableForDiet, allergens, measurement } = c.req.valid('json');
      // Saved without repeats, so a list never holds the same label twice.
      const values = {
        suitableForDiet: [...new Set(suitableForDiet)],
        allergens: [...new Set(allergens)],
        measurement,
      };
      return c.json(await repo.upsertPreferences(db(), c.var.userId, values), 200);
    })
    .openapi(r.getExploreShow, async (c) => c.json({ show: await repo.findExploreShow(db(), c.var.userId) }, 200))
    .openapi(r.putExploreShow, async (c) =>
      c.json({ show: await repo.saveExploreShow(db(), c.var.userId, c.req.valid('json').show) }, 200),
    )
    .openapi(r.getPantryReminders, async (c) =>
      c.json({ days: await repo.findPantryReminderDays(db(), c.var.userId) }, 200),
    )
    .openapi(r.putPantryReminders, async (c) => {
      const { days } = c.req.valid('json');
      await repo.savePantryReminderDays(db(), c.var.userId, days);
      return c.json({ days }, 200);
    })
    .openapi(r.getOnboarding, async (c) => c.json({ done: await repo.isWelcomeDone(db(), c.var.userId) }, 200))
    .openapi(r.putOnboarding, async (c) => {
      const { done } = c.req.valid('json');
      await repo.setWelcomeDone(db(), c.var.userId, done);
      return c.json({ done }, 200);
    });
}
