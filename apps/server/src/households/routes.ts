// REST routes for households, their invites and what is shared with them. All need an account.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import type { Db, repo } from '@tanoor/db';
import { type Auth, requireUser, type UserVars } from '@/auth';
import type { SendMail } from '@/email';
import { errorResponses as errors, jsonBody, jsonContent, newApi, writeLimit } from '@/http/openapi';
import { createLimiter } from '@/http/rate-limit';
import * as grants from './grants';
import * as invites from './invites';
import * as members from './members';
import {
  AcceptInput,
  CreatedHouseholdInvite,
  GrantInput,
  GrantParams,
  HouseholdDetail,
  HouseholdId,
  HouseholdInput,
  HouseholdInvite,
  HouseholdInviteInput,
  HouseholdPatch,
  HouseholdSchema,
  InviteParams,
  MemberInput,
  MemberParams,
  ResourceGrant,
  ResourceParams,
  SharedPage,
  SharedQuery,
} from './schemas';

export const REDEEMS_PER_MINUTE = 10;
export const EMAILS_PER_HOUR = 10;
export const TOO_MANY_TRIES = 'Too many tries. Wait a minute, then try again.';
export const TOO_MANY_EMAILS = "You've sent a lot of invites. Try again later, or hand over the code.";

const tags: string[] = ['Households'];
const signedIn = { 401: errors[401], 403: errors[403] } as const;
const base = { 400: errors[400], ...signedIn, 404: errors[404] } as const;
const conflict = { 409: errors[409], 413: errors[413] } as const;
const gone = { 204: { description: 'Done' }, ...base } as const;

const r = {
  list: createRoute({
    method: 'get',
    path: '/households',
    operationId: 'listHouseholds',
    tags,
    summary: 'The households you belong to, A to Z',
    responses: { 200: jsonContent(z.array(HouseholdSchema), 'Your households'), ...signedIn },
  }),
  create: createRoute({
    method: 'post',
    path: '/households',
    operationId: 'createHousehold',
    tags,
    summary: 'Start a household; you are its owner. Nothing of yours is shared by this.',
    request: jsonBody(HouseholdInput),
    responses: { 201: jsonContent(HouseholdSchema, 'The household'), 400: errors[400], ...signedIn, ...conflict },
  }),
  get: createRoute({
    method: 'get',
    path: '/households/{id}',
    operationId: 'getHousehold',
    tags,
    summary: 'A household you are in, with its members',
    request: { params: HouseholdId },
    responses: { 200: jsonContent(HouseholdDetail, 'The household'), ...base },
  }),
  update: createRoute({
    method: 'patch',
    path: '/households/{id}',
    operationId: 'updateHousehold',
    tags,
    summary: "Change the household's name or picture (owner or admin)",
    request: { params: HouseholdId, ...jsonBody(HouseholdPatch) },
    responses: { 200: jsonContent(HouseholdSchema, 'The household'), ...base, ...conflict },
  }),
  remove: createRoute({
    method: 'delete',
    path: '/households/{id}',
    operationId: 'deleteHousehold',
    tags,
    summary: 'Delete the household, its invites and its grants (owner). What was shared stays with its owner.',
    request: { params: HouseholdId },
    responses: gone,
  }),
  setRole: createRoute({
    method: 'patch',
    path: '/households/{id}/members/{userId}',
    operationId: 'updateHouseholdMember',
    tags,
    summary: "Change a member's role",
    request: { params: MemberParams, ...jsonBody(MemberInput) },
    responses: { ...gone, ...conflict },
  }),
  removeMember: createRoute({
    method: 'delete',
    path: '/households/{id}/members/{userId}',
    operationId: 'removeHouseholdMember',
    tags,
    summary: 'Remove a member, or leave (your own id). What they shared stops being shared.',
    request: { params: MemberParams },
    responses: { ...gone, 409: errors[409] },
  }),
  listInvites: createRoute({
    method: 'get',
    path: '/households/{id}/invites',
    operationId: 'listHouseholdInvites',
    tags,
    summary: 'Unused invites (owner or admin). Codes are never shown again.',
    request: { params: HouseholdId },
    responses: { 200: jsonContent(z.array(HouseholdInvite), 'Invites'), ...base },
  }),
  createInvite: createRoute({
    method: 'post',
    path: '/households/{id}/invites',
    operationId: 'createHouseholdInvite',
    tags,
    summary: 'Make a single-use code that expires in 7 days; with an address, email it too (needs a mail server)',
    request: { params: HouseholdId, ...jsonBody(HouseholdInviteInput) },
    responses: {
      201: jsonContent(CreatedHouseholdInvite, 'The invite, its code and link, shown once'),
      ...base,
      413: errors[413],
      429: errors[429],
    },
  }),
  revokeInvite: createRoute({
    method: 'delete',
    path: '/households/{id}/invites/{inviteId}',
    operationId: 'revokeHouseholdInvite',
    tags,
    summary: 'Revoke an invite (owner or admin)',
    request: { params: InviteParams },
    responses: gone,
  }),
  accept: createRoute({
    method: 'post',
    path: '/household-invites/accept',
    operationId: 'acceptHouseholdInvite',
    tags,
    summary: 'Join a household with a code',
    request: jsonBody(AcceptInput),
    responses: {
      200: jsonContent(HouseholdSchema, 'The household you joined'),
      400: errors[400],
      ...signedIn,
      ...conflict,
      429: errors[429],
    },
  }),
  shared: createRoute({
    method: 'get',
    path: '/households/{id}/shared',
    operationId: 'listHouseholdShared',
    tags,
    summary: 'The recipes, collections and shopping lists shared with this household that your role may see',
    request: { params: HouseholdId, query: SharedQuery },
    responses: { 200: jsonContent(SharedPage, 'A page of what is shared'), ...base },
  }),
  grants: createRoute({
    method: 'get',
    path: '/grants/{resourceType}/{resourceId}',
    operationId: 'listResourceGrants',
    tags,
    summary: 'The households your recipe, collection or shopping list is shared with',
    request: { params: ResourceParams },
    responses: { 200: jsonContent(z.array(ResourceGrant), 'Grants'), ...base },
  }),
  grant: createRoute({
    method: 'put',
    path: '/households/{id}/grants/{resourceType}/{resourceId}',
    operationId: 'grantResource',
    tags,
    summary:
      'Share your recipe, collection or shopping list with a household; send per-role overrides to narrow or widen',
    request: { params: GrantParams, ...jsonBody(GrantInput) },
    responses: { ...gone, 413: errors[413] },
  }),
  revoke: createRoute({
    method: 'delete',
    path: '/households/{id}/grants/{resourceType}/{resourceId}',
    operationId: 'revokeResourceGrant',
    tags,
    summary: 'Stop sharing your recipe, collection or shopping list with a household',
    request: { params: GrantParams },
    responses: gone,
  }),
};

const inviteOut = (i: repo.HouseholdInviteRow): z.infer<typeof HouseholdInvite> => ({
  id: i.id,
  roleName: i.role,
  email: i.email,
  expires: i.expiresAt.toISOString(),
  dateCreated: i.dateCreated.toISOString(),
});
const householdOut = (h: repo.HouseholdRow): z.infer<typeof HouseholdSchema> => ({
  id: h.id,
  name: h.name,
  image: h.image,
  roleName: h.role,
  memberCount: h.memberCount,
});

/** Without `deps` (the OpenAPI dump) the routes are described but never run. */
export function householdsApi(deps?: {
  db: Db;
  auth: Auth;
  appUrl: string;
  sendMail?: SendMail;
  requireEmailVerification: boolean;
}): OpenAPIHono<UserVars> {
  const d = (): NonNullable<typeof deps> => {
    if (!deps) throw new Error('household routes ran without a database');
    return deps;
  };
  const db = (): Db => d().db;
  const redeems = createLimiter({ limit: REDEEMS_PER_MINUTE, windowMs: 60_000 });
  const emails = createLimiter({ limit: EMAILS_PER_HOUR, windowMs: 60 * 60_000 });
  const app = newApi<UserVars>();
  const user = requireUser(deps?.auth, { requireVerified: Boolean(deps?.requireEmailVerification) });
  const paths = ['/households', '/households/*', '/household-invites/*', '/grants/*'];
  for (const path of paths) app.use(path, user);
  app.on(['POST', 'PUT', 'PATCH'], paths, writeLimit);

  return app
    .openapi(r.list, async (c) => c.json((await members.listHouseholds(db(), c.var.userId)).map(householdOut), 200))
    .openapi(r.create, async (c) =>
      c.json(householdOut(await members.createHousehold(db(), c.var.userId, c.req.valid('json').name)), 201),
    )
    .openapi(r.get, async (c) => {
      const h = await members.getHousehold(db(), c.var.userId, c.req.valid('param').id);
      const member = h.members.map((m) => ({
        id: m.userId,
        name: m.name,
        roleName: m.role,
        dateJoined: m.dateJoined.toISOString(),
      }));
      return c.json({ ...householdOut(h), member }, 200);
    })
    .openapi(r.update, async (c) => {
      const patch = c.req.valid('json');
      const row = await members.updateHousehold(db(), c.var.userId, c.req.valid('param').id, patch);
      return c.json(householdOut(row), 200);
    })
    .openapi(r.remove, async (c) => {
      await members.deleteHousehold(db(), c.var.userId, c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(r.setRole, async (c) => {
      const { id, userId } = c.req.valid('param');
      await members.setRole(db(), c.var.userId, id, userId, c.req.valid('json').roleName);
      return c.body(null, 204);
    })
    .openapi(r.removeMember, async (c) => {
      const { id, userId } = c.req.valid('param');
      await members.removeMember(db(), c.var.userId, id, userId);
      return c.body(null, 204);
    })
    .openapi(r.listInvites, async (c) => {
      const rows = await invites.listHouseholdInvites(db(), c.var.userId, c.req.valid('param').id);
      return c.json(rows.map(inviteOut), 200);
    })
    .openapi(r.createInvite, async (c) => {
      const input = c.req.valid('json');
      if (input.email && !emails.allow(c.var.userId)) return c.json({ error: TOO_MANY_EMAILS }, 429);
      const made = await invites.createHouseholdInvite(d(), c.var.userId, c.req.valid('param').id, input);
      return c.json({ ...made, invite: inviteOut(made.invite) }, 201);
    })
    .openapi(r.revokeInvite, async (c) => {
      const { id, inviteId } = c.req.valid('param');
      await invites.revokeHouseholdInvite(db(), c.var.userId, id, inviteId);
      return c.body(null, 204);
    })
    .openapi(r.accept, async (c) => {
      if (!redeems.allow(c.var.userId)) return c.json({ error: TOO_MANY_TRIES }, 429);
      const row = await invites.acceptHouseholdInvite(db(), c.var.userId, c.req.valid('json').code);
      return c.json(householdOut(row), 200);
    })
    .openapi(r.shared, async (c) =>
      c.json(await grants.listShared(db(), c.var.userId, c.req.valid('param').id, c.req.valid('query').offset), 200),
    )
    .openapi(r.grants, async (c) => {
      const { resourceType, resourceId } = c.req.valid('param');
      return c.json(await grants.listGrants(db(), c.var.userId, resourceType, resourceId), 200);
    })
    .openapi(r.grant, async (c) => {
      const { id, resourceType, resourceId } = c.req.valid('param');
      const { permissions } = c.req.valid('json');
      await grants.grant(db(), c.var.userId, id, resourceType, resourceId, permissions);
      return c.body(null, 204);
    })
    .openapi(r.revoke, async (c) => {
      const { id, resourceType, resourceId } = c.req.valid('param');
      await grants.revokeGrant(db(), c.var.userId, id, resourceType, resourceId);
      return c.body(null, 204);
    });
}
