// The HTTP app: /api routes, then (in production) the built web app with an SPA fallback to index.html.
import { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { serveStatic } from 'hono/bun';
import { healthApi } from './health';
import { version } from './openapi';
import { type Ping, readyApi } from './ready';

export interface AppDeps {
  /** Resolves when the database answers; /api/ready calls it. */
  readonly ping: Ping;
  /** The built web app's folder, relative to the working directory. Unset in development (Vite serves it). */
  readonly webDir?: string;
}

export function createApp(deps: AppDeps): OpenAPIHono {
  const api = new OpenAPIHono();
  api.route('/', healthApi());
  api.route('/', readyApi(deps.ping));
  api.doc('/openapi.json', { openapi: '3.1.0', info: { title: 'Tanoor API', version } });

  const app = new OpenAPIHono();
  app.route('/api', api);
  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));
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
