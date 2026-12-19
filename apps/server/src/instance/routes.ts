// REST routes for the instance: its public face, first-run onboarding, settings and invites (admin).
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db, repo } from '@tanoor/db';
import { type Auth, requireAdmin, type UserVars } from '@/auth';
import { errorResponses as errors, jsonBody, jsonContent, newApi } from '@/http/openapi';
import * as instance from './instance-service';
import { createInviteLink, listInvites, revokeInvite } from './invites';
import { CreatedInvite, InstanceSettings, InstanceSettingsPatch, Invite, Onboard, PublicInstance } from './schemas';

const tags: string[] = ['Instance'];
const admin: Pick<typeof errors, 401 | 403> = { 401: errors[401], 403: errors[403] };

const r = {
  getInstance: createRoute({
    method: 'get',
    path: '/instance',
    operationId: 'getInstance',
    tags,
    summary: "The instance's name and public settings, and whether it still needs setting up",
    responses: { 200: jsonContent(PublicInstance, 'The instance') },
  }),
  onboard: createRoute({
    method: 'post',
    path: '/admin/instance/onboard',
    operationId: 'onboardInstance',
    tags,
    summary: 'Name the instance and apply a purpose preset, once (admin only)',
    request: jsonBody(Onboard),
    responses: {
      200: jsonContent(InstanceSettings, 'The settings'),
      400: errors[400],
      ...admin,
      409: errors[409],
    },
  }),
  getSettings: createRoute({
    method: 'get',
    path: '/admin/instance',
    operationId: 'getInstanceSettings',
    tags,
    summary: "The instance's settings (admin only)",
    responses: { 200: jsonContent(InstanceSettings, 'The settings'), ...admin },
  }),
  updateSettings: createRoute({
    method: 'patch',
    path: '/admin/instance',
    operationId: 'updateInstanceSettings',
    tags,
    summary: "Change the instance's settings (admin only)",
    request: jsonBody(InstanceSettingsPatch),
    responses: { 200: jsonContent(InstanceSettings, 'The settings after the change'), 400: errors[400], ...admin },
  }),
  listInvites: createRoute({
    method: 'get',
    path: '/admin/invites',
    operationId: 'listInvites',
    tags,
    summary: 'Invite links, newest first (admin only). Tokens are never shown again.',
    responses: { 200: jsonContent(z.array(Invite), 'Invites'), ...admin },
  }),
  createInvite: createRoute({
    method: 'post',
    path: '/admin/invites',
    operationId: 'createInvite',
    tags,
    summary: 'Make a single-use invite link that expires in 7 days (admin only)',
    responses: { 201: jsonContent(CreatedInvite, 'The invite and its link, shown once'), ...admin },
  }),
  deleteInvite: createRoute({
    method: 'delete',
    path: '/admin/invites/{id}',
    operationId: 'deleteInvite',
    tags,
    summary: 'Revoke an invite link (admin only)',
    request: { params: z.object({ id: z.string() }) },
    responses: { 204: { description: 'Revoked' }, 404: errors[404], ...admin },
  }),
};

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);
const inviteOut = (i: repo.InviteRow & { usedByName?: string | null }): z.infer<typeof Invite> => ({
  id: i.id,
  expiresAt: i.expiresAt.toISOString(),
  usedAt: iso(i.usedAt),
  usedBy: i.usedByName ? { name: i.usedByName } : null,
  createdAt: i.createdAt.toISOString(),
});

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function instanceApi(deps?: {
  db: Db;
  auth: Auth;
  appUrl: string;
  emailEnabled: boolean;
  requireEmailVerification: boolean;
  captchaSiteKey?: string | undefined;
  passkeys: boolean;
  socialProviders: string[];
  viewCounts: boolean;
  aiImport: boolean;
}): OpenAPIHono<UserVars> {
  const app = newApi<UserVars>();
  app.use('/admin/*', requireAdmin(deps?.auth));
  const d = (): NonNullable<typeof deps> => {
    if (!deps) throw new Error('instance routes ran without a database');
    return deps;
  };
  return app
    .openapi(r.getInstance, async (c) =>
      c.json(
        await instance.getPublicInstance(d().db, {
          emailEnabled: d().emailEnabled,
          requireEmailVerification: d().requireEmailVerification,
          captchaSiteKey: d().captchaSiteKey,
          passkeys: d().passkeys,
          socialProviders: d().socialProviders,
          viewCounts: d().viewCounts,
          aiImport: d().aiImport,
        }),
        200,
      ),
    )
    .openapi(r.onboard, async (c) => {
      const settings = await instance.onboard(d().db, c.req.valid('json'));
      return settings
        ? c.json(settings, 200)
        : c.json({ error: 'This Tanoor is already set up. Change settings in Instance settings.' }, 409);
    })
    .openapi(r.getSettings, async (c) => c.json(await instance.getInstanceSettings(d().db), 200))
    .openapi(r.updateSettings, async (c) =>
      c.json(await instance.updateInstanceSettings(d().db, c.req.valid('json')), 200),
    )
    .openapi(r.listInvites, async (c) => c.json((await listInvites(d().db)).map(inviteOut), 200))
    .openapi(r.createInvite, async (c) => {
      const { invite, url } = await createInviteLink(d().db, c.var.userId, d().appUrl);
      return c.json({ invite: inviteOut(invite), url }, 201);
    })
    .openapi(r.deleteInvite, async (c) =>
      (await revokeInvite(d().db, c.req.valid('param').id)) ? c.body(null, 204) : c.json({ error: 'Not found' }, 404),
    );
}
