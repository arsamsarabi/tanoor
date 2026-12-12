// Admin-only backup and restore of the whole instance. The role is checked (requireAdmin) before the
// restore body is read. The archive holds every user's password hash and all private recipes.

import { Readable } from 'node:stream';
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db } from '@tanoor/db';
import type { MediaStorage } from '@tanoor/media';
import { type Auth, requireAdmin, type UserVars } from '@/auth';
import { errorResponses as errors, jsonContent, newApi } from '@/http/openapi';
import { createBackup } from './backup-service';
import { createRestorer, type Restorer } from './restore-service';

const tags: string[] = ['Instance'];
const admin = { 401: errors[401], 403: errors[403] } as const;
const GZIP = new Set(['application/gzip', 'application/x-gzip']);

const binary = z.string().openapi({ format: 'binary' });
const Restored = z
  .object({ restored: z.record(z.string(), z.number().int()), signedOut: z.literal(true) })
  .openapi('RestoreResult');

const r = {
  backup: createRoute({
    method: 'get',
    path: '/admin/backup',
    operationId: 'downloadBackup',
    tags,
    summary: 'Download the whole instance as a tar.gz: every account, recipe and photo (admin only)',
    responses: {
      200: { description: 'The backup archive', content: { 'application/gzip': { schema: binary } } },
      ...admin,
    },
  }),
  restore: createRoute({
    method: 'post',
    path: '/admin/restore',
    operationId: 'restoreBackup',
    tags,
    summary: 'Replace the whole instance with a backup; everyone is signed out (admin only)',
    request: { body: { required: true, content: { 'application/gzip': { schema: binary } } } },
    responses: {
      200: jsonContent(Restored, 'Rows restored per table'),
      400: errors[400],
      ...admin,
      409: errors[409],
    },
  }),
};

export interface BackupApiDeps {
  db: Db;
  auth: Auth;
  storage: MediaStorage;
  /** Test hook: a custom restorer (smaller upload cap). */
  restorer?: Restorer;
}

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function backupApi(deps?: BackupApiDeps): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  app.use('/admin/backup', requireAdmin(deps?.auth));
  app.use('/admin/restore', requireAdmin(deps?.auth));
  let restorer: Restorer | undefined;
  const need = (): BackupApiDeps & { restorer: Restorer } => {
    if (!deps) throw new Error('backup routes ran without a database');
    restorer ??= deps.restorer ?? createRestorer(deps);
    return { ...deps, restorer };
  };
  return app
    .openapi(r.backup, async (c) => {
      const { filename, body } = await createBackup(need());
      return c.body(Readable.toWeb(body) as ReadableStream<Uint8Array>, 200, {
        'Content-Type': 'application/gzip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      });
    })
    .openapi(r.restore, async (c) => {
      const type = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
      if (!GZIP.has(type)) return c.json({ error: 'Send the backup as application/gzip.' }, 400);
      const length = Number(c.req.header('content-length'));
      const result = await need().restorer.restore(
        c.req.raw.body,
        Number.isFinite(length) && c.req.header('content-length') ? length : null,
        c.var.userId,
      );
      return c.json(result, 200);
    });
}
