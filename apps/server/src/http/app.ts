// The HTTP app: /api routes, then (in production) the built web app with an SPA fallback to index.html.
import { OpenAPIHono } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import type { Context } from 'hono';
import { serveStatic } from 'hono/bun';
import { etag } from 'hono/etag';
import { secureHeaders } from 'hono/secure-headers';
import { type AiImporter, aiImportApi } from '@/ai-import';
import { type Auth, CLIENT_IP_HEADER } from '@/auth';
import { backupApi } from '@/backup';
import { calendarApi, davRoutes, feedRoutes } from '@/calendar';
import { cookbookApi } from '@/cookbook';
import { cookingNotesApi } from '@/cooking-notes';
import type { SendMail } from '@/email';
import { engagementApi } from '@/engagement';
import { exportApi } from '@/export';
import { householdsApi } from '@/households';
import { type EnqueueImport, importsApi } from '@/imports';
import { instanceApi } from '@/instance';
import { lineageApi } from '@/lineage';
import { mcpApi } from '@/mcp';
import { mealPlanApi } from '@/meal-plan';
import { type MediaDeps, mediaApi } from '@/media';
import { moderationApi } from '@/moderation';
import { organisationApi } from '@/organisation';
import { preferencesApi } from '@/preferences';
import { profilePage, profilesApi } from '@/profiles';
import { recipePage, recipesApi } from '@/recipes';
import { reimportApi } from '@/reimport';
import { searchApi } from '@/search';
import { shoppingApi } from '@/shopping';
import { socialApi } from '@/social';
import {
  adminTokensApi,
  bearerAuth,
  DEFAULT_DAY_LIMIT,
  DEFAULT_MINUTE_LIMIT,
  type RouteLookup,
  routeLookup,
  type TokenLimits,
  tokenLimiter,
  tokensApi,
} from '@/tokens';
import { viewsApi } from '@/views';
import { clientIp } from './client-ip';
import { handleError } from './errors';
import { type GlobalLimitOptions, globalRateLimit } from './global-rate-limit';
import { healthApi } from './health';
import { version } from './openapi';
import { publicDocument } from './public-openapi';
import { type Ping, readyApi } from './ready';

export interface AppDeps {
  /** Resolves when the database answers; /api/ready calls it. */
  readonly ping: Ping;
  /** The built web app's folder, relative to the working directory. Unset in development (Vite serves it). */
  readonly webDir?: string;
  /** The database and Better Auth. Without them (the OpenAPI dump) routes are described but not run. */
  readonly db?: Db;
  readonly auth?: Auth;
  /** TANOOR_URL, for invite links. */
  readonly appUrl?: string;
  /** The mailer, when email is set up: password reset is offered and household invites can be emailed. */
  readonly sendMail?: SendMail;
  readonly requireEmailVerification?: boolean;
  /** Turnstile's public key; the sign-up forms show the check when it is set. */
  readonly captchaSiteKey?: string | undefined;
  /** TANOOR_PASSKEYS: the sign-in page offers passkeys. Off when absent. */
  readonly passkeys?: boolean;
  /** The providers (`google`, `github`) the sign-in pages offer; empty when none is set up. */
  readonly socialProviders?: readonly string[];
  /** View counting: TANOOR_VIEW_COUNTS, and the secret that keys the visitor hash. Off when absent. */
  readonly viewCounts?: { enabled: boolean; secret: string };
  /** TANOOR_TRUSTED_PROXY. */
  readonly trustedProxy?: boolean;
  /** Baseline limit on every /api route (see global-rate-limit.ts). Off when absent. */
  readonly rateLimit?: GlobalLimitOptions;
  /** API tokens (see tokens/): the operator switch, the longest life in days and the per-token limits. */
  readonly apiTokens?: { enabled: boolean; maxDays: number; limits: TokenLimits; now?: () => number };
  /** TANOOR_MCP: the MCP endpoint at /api/mcp (needs API tokens on too). On when absent. */
  readonly mcpEnabled?: boolean;
  /** Warn-only limits on accounts and photo bytes (0 = off). */
  readonly softLimits?: { users: number; storageBytes: number };
  /** Photo storage and the variants queue. */
  readonly media?: MediaDeps;
  /** The import queue. */
  readonly enqueueImport?: EnqueueImport;
  /** AI-assisted import; absent when the operator set no key (the routes answer 404 and the instance says so). */
  readonly aiImport?: AiImporter;
}

export function createApp(deps: AppDeps): OpenAPIHono {
  const api = new OpenAPIHono();
  api.route('/', healthApi());
  api.route('/', readyApi(deps.ping));
  api.route(
    '/',
    instanceApi(
      deps.db && deps.auth && deps.appUrl
        ? {
            db: deps.db,
            auth: deps.auth,
            appUrl: deps.appUrl,
            emailEnabled: Boolean(deps.sendMail),
            requireEmailVerification: Boolean(deps.requireEmailVerification),
            captchaSiteKey: deps.captchaSiteKey,
            passkeys: Boolean(deps.passkeys),
            socialProviders: [...(deps.socialProviders ?? [])],
            viewCounts: Boolean(deps.viewCounts?.enabled),
            aiImport: Boolean(deps.aiImport),
          }
        : undefined,
    ),
  );
  const userDeps =
    deps.db && deps.auth
      ? { db: deps.db, auth: deps.auth, requireEmailVerification: Boolean(deps.requireEmailVerification) }
      : undefined;
  api.route('/', recipesApi(userDeps));
  api.route(
    '/',
    viewsApi(
      userDeps && {
        ...userDeps,
        trustedProxy: deps.trustedProxy,
        secret: deps.viewCounts?.secret ?? '',
        enabled: Boolean(deps.viewCounts?.enabled),
      },
    ),
  );
  api.route(
    '/',
    householdsApi(userDeps && deps.appUrl ? { ...userDeps, appUrl: deps.appUrl, sendMail: deps.sendMail } : undefined),
  );
  api.route(
    '/',
    importsApi(userDeps && deps.enqueueImport ? { ...userDeps, enqueueImport: deps.enqueueImport } : undefined),
  );
  api.route('/', aiImportApi(userDeps && { ...userDeps, aiImport: deps.aiImport }));
  api.route('/', organisationApi(userDeps));
  api.route('/', searchApi(userDeps && { ...userDeps, trustedProxy: deps.trustedProxy }));
  api.route('/', profilesApi(userDeps && { ...userDeps, trustedProxy: deps.trustedProxy }));
  api.route('/', socialApi(userDeps));
  api.route('/', engagementApi(userDeps));
  api.route('/', lineageApi(userDeps));
  api.route('/', shoppingApi(userDeps));
  api.route('/', mealPlanApi(userDeps));
  api.route('/', calendarApi(userDeps && deps.appUrl ? { ...userDeps, appUrl: deps.appUrl } : undefined));
  api.route('/', preferencesApi(userDeps));
  api.route(
    '/',
    moderationApi(userDeps && { ...userDeps, softLimits: deps.softLimits ?? { users: 0, storageBytes: 0 } }),
  );
  api.route('/', cookingNotesApi(userDeps));
  const tokenSettings = { enabled: deps.apiTokens?.enabled ?? true, maxDays: deps.apiTokens?.maxDays ?? 365 };
  api.route('/', tokensApi(userDeps && { ...userDeps, settings: tokenSettings }));
  if (deps.db && tokenSettings.enabled && (deps.mcpEnabled ?? true)) {
    // Tool calls go back through the whole app (limiter, bearer check, route policy, rules), not to services.
    api.route(
      '/',
      mcpApi({
        call: (method: string, path: string, authorization: string, body?: unknown): Response | Promise<Response> =>
          app.request(path, {
            method,
            headers: { authorization, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          }),
      }),
    );
  }
  api.route('/', adminTokensApi(userDeps && { ...userDeps, now: deps.apiTokens?.now }));
  api.route('/', backupApi(userDeps && deps.media ? { ...userDeps, storage: deps.media.storage } : undefined));
  api.route(
    '/',
    exportApi(
      userDeps && deps.media && deps.appUrl
        ? { ...userDeps, storage: deps.media.storage, appUrl: deps.appUrl }
        : undefined,
    ),
  );
  api.route('/', cookbookApi(userDeps && deps.media ? { ...userDeps, storage: deps.media.storage } : undefined));
  api.route('/', reimportApi(userDeps && deps.media ? { ...userDeps, media: deps.media } : undefined));
  api.route('/', mediaApi(userDeps && deps.media ? { ...userDeps, media: deps.media } : undefined));
  const fullDoc = { openapi: '3.1.0', info: { title: 'Tanoor API', version } } as const;
  api.doc('/openapi.json', fullDoc);

  const app = new OpenAPIHono();
  app.onError(handleError);
  app.use(
    '*',
    secureHeaders({ xFrameOptions: 'DENY', strictTransportSecurity: false, crossOriginResourcePolicy: false }),
  );
  const { auth } = deps;
  if (deps.rateLimit) app.use('/api/*', globalRateLimit(deps.rateLimit, deps.trustedProxy));
  // The token-facing API description: public, cacheable, and gone (404) when the operator turns API tokens off.
  // Declared before bearerAuth, so a token sent along does not get a 403 for it.
  if (tokenSettings.enabled) {
    const serverUrl = deps.appUrl?.replace(/\/$/, '') ?? 'https://your-tanoor.example.com';
    let body: string | undefined;
    app.get('/api/openapi-tokens.json', etag(), (c) => {
      body ??= JSON.stringify(publicDocument(api.getOpenAPIDocument(fullDoc) as never, serverUrl));
      c.header('Cache-Control', 'public, max-age=3600');
      return c.body(body, 200, { 'Content-Type': 'application/json' });
    });
  }
  // After every route is declared, so the policy lookup knows them all; until then no token request arrives.
  const lookup: RouteLookup = routeLookup(api.routes);
  // Tokens on, MCP off: say 404, not the 403 a token gets on a route it may not use.
  if (!(deps.mcpEnabled ?? true)) app.all('/api/mcp', (c) => c.json({ error: 'Not found' }, 404));
  if (deps.db && tokenSettings.enabled) {
    const limits = deps.apiTokens?.limits ?? { minute: DEFAULT_MINUTE_LIMIT, day: DEFAULT_DAY_LIMIT };
    app.use(
      '/api/*',
      bearerAuth({
        db: deps.db,
        lookup,
        limiter: tokenLimiter(deps.db, limits, deps.apiTokens?.now),
        trustedProxy: deps.trustedProxy,
        now: deps.apiTokens?.now,
      }),
    );
  }
  if (auth)
    app.on(['GET', 'POST'], '/api/auth/*', (c) => {
      // Whatever the client sent in this header is replaced by the address Tanoor trusts.
      const req = new Request(c.req.raw);
      req.headers.set(CLIENT_IP_HEADER, clientIp(c, deps.trustedProxy));
      return auth.handler(req);
    });
  app.route('/api', api);
  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));
  // Calendar apps: outside /api, with their own sign-in (an app password, or the feed's secret URL), and
  // before the SPA fallback.
  if (userDeps && deps.appUrl) {
    const calendarDeps = { ...userDeps, appUrl: deps.appUrl, trustedProxy: deps.trustedProxy };
    app.route('/', davRoutes(calendarDeps));
    app.route('/', feedRoutes(calendarDeps));
  }
  const { webDir } = deps;
  if (webDir) {
    app.use(
      '/*',
      serveStatic({
        root: webDir,
        onFound: (path: string, c: Context): void => {
          // Vite fingerprints everything under assets/, so those can be cached for good.
          c.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
        },
      }),
    );
    // Anything under /assets/ that isn't on disk is a real 404, not the SPA page.
    app.get('/assets/*', (c) => c.notFound());
    // Shared recipe pages carry their JSON-LD in the HTML, for crawlers that don't run the app.
    const { db, appUrl } = deps;
    if (db && appUrl) {
      for (const [path, jsonLd] of [
        ['/recipes/:id', true],
        ['/recipes/:id/cook', false],
      ] as const) {
        app.get(path, async (c, next) => {
          const html = await Bun.file(`${webDir}/index.html`).text();
          const page = await recipePage(db, html, c.req.param('id'), appUrl.replace(/\/$/, ''), { jsonLd });
          if (page === html) return next();
          c.header('Cache-Control', 'no-cache');
          return c.html(page);
        });
      }
    }
    if (db && appUrl) {
      app.get('/u/:handle', async (c, next) => {
        const html = await Bun.file(`${webDir}/index.html`).text();
        const page = await profilePage(db, html, c.req.param('handle'), appUrl.replace(/\/$/, ''));
        if (page === html) return next();
        c.header('Cache-Control', 'no-cache');
        return c.html(page);
      });
    }
    app.get(
      '/*',
      serveStatic({
        path: `${webDir}/index.html`,
        onFound: (_path: string, c: Context): void => c.header('Cache-Control', 'no-cache'),
      }),
    );
  }
  return app;
}
