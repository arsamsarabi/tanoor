// Better Auth: email and password accounts, sessions in Postgres, and the admin plugin's roles.
// The first account on an instance is its admin and must carry the setup code from the server log;
// later sign-ups follow the instance's registration policy (single-user, invite-only or open).
//
// With email set up, Better Auth sends password reset links and, when required, new accounts confirm
// their address before signing in. The admin's address counts as confirmed: the setup code already
// proves they run the server, and a mail server that isn't working yet mustn't lock them out.

import { type PasskeyOptions, passkey } from '@better-auth/passkey';
import { HOUSEHOLD_LIMITS } from '@tanoor/core/households';
import { admitSignUp } from '@tanoor/core/instance';
import { log } from '@tanoor/core/log';
import { type Db, repo, schema } from '@tanoor/db';
import { type BetterAuthOptions, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getOAuthState, getSessionFromCtx } from 'better-auth/api';
import { admin, captcha } from 'better-auth/plugins';
import { type AccountEmailKind, accountEmail, mailContext, type SendMail } from '@/email';
import { HOUSEHOLD_INVITE_HEADER, hashHouseholdCode } from '@/households/codes';
import { FULL, releaseHouseholds } from '@/households/members';
import { hashInviteToken, INVITE_HEADER } from '@/instance/invites';
import { SETUP_CODE_HEADER, type SetupGate } from '@/instance/setup-code';
import { OAUTH_EMAIL_UNVERIFIED, OAUTH_FIRST_ACCOUNT, type SocialProviderId, type SocialProviders } from './social';

export const SIGN_UPS_CLOSED = 'Sign-ups are closed on this Tanoor. Ask its admin if you need an account.';
export const INVITE_REQUIRED = 'This Tanoor is invite-only. Ask its admin for an invite link.';
export const INVITE_INVALID = 'That invite link has expired or has already been used. Ask for a new one.';
export const HOUSEHOLD_CODE_REFUSED =
  "That household code can't create an account: it may have expired or been used. Ask the admin for an invite link.";
export const WRONG_SETUP_CODE = "That setup code isn't right. Find the current one in the server log.";
export const NAME_TOO_LONG = 'Use a name of 100 characters or fewer.';
export const ADMIN_CANNOT_DELETE = "The admin account can't be deleted: it runs this Tanoor.";
export const LAST_SIGN_IN_METHOD =
  "That's your only way to sign in. Add a password, a passkey or another provider first, so you can't lock yourself out.";
export const CONFIRM_EMAIL_TO_SIGN_IN = 'Confirm your email address first: check your inbox for the link.';
export const SETUP_LOCKED = 'Too many wrong setup codes. Restart Tanoor, then use the new code from the server log.';

type AfterPasskeyVerification = Parameters<
  NonNullable<NonNullable<PasskeyOptions['authentication']>['afterVerification']>
>[0];

/** The header the HTTP app puts the resolved client address in before Better Auth sees a request. */
export const CLIENT_IP_HEADER = 'x-tanoor-client-ip';

/** Where the links in account emails land in the web app. */
export const VERIFY_EMAIL_PATH = '/verify-email';
export const RESET_PASSWORD_PATH = '/reset-password';

export interface AuthOptions {
  secret: string;
  /** TANOOR_URL. */
  baseURL: string;
  setupGate: SetupGate;
  /** Better Auth's per-IP limits (on in production by default); false only for automated tests. */
  rateLimit?: boolean;
  /** Without it there are no confirmation or reset emails. */
  sendMail?: SendMail;
  /** New accounts confirm their address before signing in. Needs `sendMail`. */
  requireEmailVerification?: boolean;
  /** Set to make sign-up (and only sign-up) need a solved Cloudflare Turnstile check. */
  turnstileSecretKey?: string | undefined;
  /** TANOOR_PASSKEYS: sign in with passkeys. On when absent; off leaves the /passkey endpoints unmounted (404). */
  passkeys?: boolean;
  /** Google and GitHub, each only when both its id and secret are set. Nothing is offered otherwise. */
  socialProviders?: SocialProviders;
  /** Tests only: per provider, options that stand in for its token and profile calls (e.g. `getUserInfo`). */
  socialProviderOverrides?: Partial<Record<SocialProviderId, object>>;
  /** Removes stored files (a deleted account's photos). Failures are logged, not thrown: a stray file costs disk only. */
  deleteFiles?: ((keys: readonly string[]) => Promise<void>) | undefined;
}

/** Auth calls that also take away the signed-in person's calendar secrets. */
const OWN_REVOKES = new Set(['/change-password', '/revoke-sessions', '/revoke-other-sessions']);
/** And those where an admin takes away another's. */
const ADMIN_REVOKES = new Set(['/admin/set-user-password', '/admin/revoke-user-sessions', '/admin/ban-user']);
/** Better Auth's OAuth routes: the provider redirect back, and the ID-token sign-in. */
const isOAuthPath = (path: string): boolean => path.startsWith('/callback/') || path === '/sign-in/social';
const bansThroughUpdate = (path: string, body: unknown): boolean =>
  path === '/admin/update-user' && Boolean((body as { data?: { banned?: unknown } }).data?.banned);

interface EmailData {
  user: { id: string; email: string; name: string; emailVerified: boolean };
  url: string;
}

const errorField = (err: unknown, key: string): unknown =>
  typeof err === 'object' && err !== null ? (err as Record<string, unknown>)[key] : undefined;

function emailSender(
  db: Db,
  appUrl: string,
  sendMail: SendMail,
  kind: AccountEmailKind,
): (data: EmailData) => Promise<void> {
  return async ({ user, url }: EmailData): Promise<void> => {
    // Better Auth asks on every sign-up; the admin is already confirmed.
    if (kind === 'verify' && user.emailVerified) return;
    // The links land on the web app's pages whatever the client asked for.
    const link = new URL(url);
    link.searchParams.set('callbackURL', kind === 'verify' ? VERIFY_EMAIL_PATH : RESET_PASSWORD_PATH);
    // Not awaited: the reply must not take longer, or fail, only because the address has an account.
    const ctx = await mailContext(db, appUrl);
    sendMail(accountEmail(kind, user, link.toString(), ctx)).catch((err: unknown) =>
      log.warn('account email failed', {
        kind,
        userId: user.id,
        // Not the message: nodemailer's include recipient addresses.
        code: errorField(err, 'code'),
        responseCode: errorField(err, 'responseCode'),
      }),
    );
  };
}

// biome-ignore lint/nursery/useExplicitType: the inferred options type carries the plugin types Auth is built from.
function authConfig(db: Db, opts: AuthOptions) {
  const { sendMail } = opts;
  // Invites claimed in create.before, by the request context Better Auth also passes to create.after.
  const claimedInvites = new WeakMap<object, string>();
  const claimedHouseholds = new WeakMap<object, string>();
  // Photo files of accounts being deleted: read while their rows exist, removed once the rows are gone.
  const doomedFiles = new Map<string, string[]>();
  return {
    secret: opts.secret,
    baseURL: opts.baseURL,
    basePath: '/api/auth',
    rateLimit:
      opts.rateLimit === false
        ? { enabled: false }
        : {
            ...(opts.rateLimit === true && { enabled: true }),
            // Per address and path. Guessing is pointless against a passkey, but each call costs a database write.
            customRules: {
              // Each sign-in starts a redirect and each return writes sessions or accounts.
              '/sign-in/social': { window: 60, max: 20 },
              '/callback/*': { window: 60, max: 20 },
              '/passkey/verify-authentication': { window: 60, max: 10 },
              '/passkey/generate-authenticate-options': { window: 60, max: 20 },
              '/passkey/*': { window: 60, max: 30 },
            },
          },
    database: drizzleAdapter(db, { provider: 'pg', schema, usePlural: true }),
    // Redirect URIs are TANOOR_URL/api/auth/callback/<provider>. Only the email scope is asked for, and the
    // sign-in flow with an ID token from an app is off: Tanoor's own pages use the redirect.
    socialProviders: {
      ...(opts.socialProviders?.google && {
        google: {
          ...opts.socialProviders.google,
          disableIdTokenSignIn: true,
          ...opts.socialProviderOverrides?.google,
        },
      }),
      ...(opts.socialProviders?.github && {
        github: {
          ...opts.socialProviders.github,
          // `user:email` is enough to read the profile and the verified address; the default adds read:user.
          disableDefaultScope: true,
          scope: ['user:email'],
          ...opts.socialProviderOverrides?.github,
        },
      }),
    },
    account: {
      accountLinking: {
        enabled: true,
        // Nobody is trusted by name: an existing account is only linked when the provider says the address
        // is verified, and Better Auth then also needs the account's own address to be confirmed.
        trustedProviders: [],
        // Signed in, someone may add a provider whose address differs from their account's.
        allowDifferentEmails: true,
        // Tanoor's own guard (below) keeps the last way to sign in.
        allowUnlinkingAll: true,
      },
      // Tanoor never calls the provider again after sign-in, so it keeps no provider tokens.
      updateAccountOnSignIn: false,
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      requireEmailVerification: Boolean(opts.requireEmailVerification && sendMail),
      ...(sendMail && { sendResetPassword: emailSender(db, opts.baseURL, sendMail, 'reset') }),
      resetPasswordTokenExpiresIn: 60 * 60,
      // A reset is often because someone else may know the old password: sign out everywhere.
      revokeSessionsOnPasswordReset: true,
      // Calendar apps and the feed link are sign-ins too: they go with sessions, and with a ban.
      onPasswordReset: async ({ user }: { user: { id: string } }): Promise<void> => {
        await repo.deleteCalendarCredentialsOf(db, user.id);
      },
    },
    // Self-service deletion asks for the password. The databaseHooks below run for this and the admin's remove-user.
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async (user: { id: string }): Promise<void> => {
          if ((await repo.findUserRole(db, user.id)) === 'admin') {
            throw new APIError('BAD_REQUEST', { message: ADMIN_CANNOT_DELETE, code: 'ADMIN_CANNOT_DELETE' });
          }
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx): Promise<void> => {
        const removesPasskey = ctx.path === '/passkey/delete-passkey';
        if (!removesPasskey && ctx.path !== '/unlink-account') return;
        // Better Auth checks who owns it; this only keeps the last way in.
        const userId = (await getSessionFromCtx(ctx))?.user.id;
        const body = ctx.body as { id?: unknown; accountId?: unknown } | null;
        const target = removesPasskey ? body?.id : body?.accountId;
        if (!userId || typeof target !== 'string') return;
        const except = removesPasskey ? { passkeyId: target } : { accountId: target };
        if ((await repo.countOtherSignInMethods(db, userId, except)) === 0)
          throw new APIError('BAD_REQUEST', { message: LAST_SIGN_IN_METHOD, code: 'LAST_SIGN_IN_METHOD' });
      }),
      after: createAuthMiddleware(async (ctx): Promise<void> => {
        if (ctx.context.returned instanceof APIError) return;
        const revoked = OWN_REVOKES.has(ctx.path)
          ? ctx.context.session?.user.id
          : ADMIN_REVOKES.has(ctx.path) || bansThroughUpdate(ctx.path, ctx.body)
            ? (ctx.body as { userId?: string }).userId
            : undefined;
        if (revoked) await repo.deleteCalendarCredentialsOf(db, revoked);
      }),
    },
    ...(sendMail && {
      emailVerification: {
        sendVerificationEmail: emailSender(db, opts.baseURL, sendMail, 'verify'),
        // Someone who lost the first email gets a new link when they try to sign in.
        sendOnSignIn: true,
        autoSignInAfterVerification: true,
        expiresIn: 60 * 60,
      },
    }),
    plugins: [
      admin(),
      ...(opts.passkeys === false
        ? []
        : [
            passkey({
              rpName: 'Tanoor',
              // rpID and origin come from baseURL (TANOOR_URL): a wrong TANOOR_URL breaks passkeys.
              authentication: {
                // A passkey sign-in follows the password rules: an unconfirmed address can't sign in.
                afterVerification: async ({ ctx, clientData }: AfterPasskeyVerification): Promise<void> => {
                  if (!opts.requireEmailVerification || !sendMail) return;
                  const userId = await repo.findPasskeyOwner(db, String(clientData.id));
                  const user = userId ? await ctx.context.internalAdapter.findUserById(userId) : null;
                  if (user && !user.emailVerified)
                    throw new APIError('FORBIDDEN', { message: CONFIRM_EMAIL_TO_SIGN_IN, code: 'EMAIL_NOT_VERIFIED' });
                },
              },
            }),
          ]),
      ...(opts.turnstileSecretKey
        ? [
            captcha({
              provider: 'cloudflare-turnstile',
              secretKey: opts.turnstileSecretKey,
              // The default list also covers sign-in and password reset, whose forms show no check.
              endpoints: ['/sign-up/email'],
            }),
          ]
        : []),
    ],
    // Rate limits key on the address the HTTP app resolved (clientIp), never on a client's own header.
    advanced: { ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
    databaseHooks: {
      account: {
        create: {
          before: async <A extends { providerId: string }>(account: A): Promise<{ data: A }> => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
      },
      user: {
        create: {
          before: async <U extends { name: string; email: string; emailVerified?: boolean }>(
            data: U,
            ctx: { path: string; headers?: Headers } | null,
          ): Promise<{ data: U & { role: string; emailVerified?: boolean } }> => {
            const oauth = ctx !== null && isOAuthPath(ctx.path);
            const user = oauth
              ? { ...data, name: data.name.trim().slice(0, 100) || data.email.split('@')[0] || 'Cook' }
              : data;
            // The name goes into email text.
            if (user.name.length > 100 && !oauth) throw new APIError('BAD_REQUEST', { message: NAME_TOO_LONG });
            // A provider decides the name and the address. An address it hasn't confirmed proves nothing.
            if (oauth && !user.emailVerified)
              throw new APIError('BAD_REQUEST', { message: OAUTH_EMAIL_UNVERIFIED, code: 'OAUTH_EMAIL_UNVERIFIED' });
            const selfSignUp = ctx !== null && ctx.path !== '/admin/create-user';
            // An OAuth sign-up leaves the site and comes back, so a sign-up page puts its links in the OAuth state.
            const state = oauth ? await getOAuthState() : null;
            const stateValue = (key: string): string | null => {
              const v = (state as Record<string, unknown> | null)?.[key];
              return typeof v === 'string' && v ? v : null;
            };
            const inviteToken = selfSignUp ? (ctx.headers?.get(INVITE_HEADER) ?? stateValue('invite')) : null;
            const [users, settings] = await Promise.all([repo.countUsers(db), repo.findInstanceSettings(db)]);
            // If the user insert fails after the claim, the invite is spent; accepted, the admin issues a new one.
            // Claimed before admitting, in one UPDATE, so two sign-ups can't share an invite.
            // Not FORBIDDEN: with confirmation on, Better Auth turns a 403 from here into its
            // "check your email" reply, and the message would be lost.
            let hasInvite = false;
            // A household code joins the new account to that household. On an invite-only instance one the
            // admin made also admits the sign-up, when there is no account invite.
            const householdCode = selfSignUp
              ? (ctx.headers?.get(HOUSEHOLD_INVITE_HEADER) ?? stateValue('householdInvite'))
              : null;
            // One transaction, so a refused claim spends neither secret.
            await db.transaction(async (tx) => {
              if (inviteToken && users > 0 && settings.registration === 'invite_only') {
                const hash = await hashInviteToken(inviteToken);
                hasInvite = await repo.claimInvite(tx, hash);
                if (!hasInvite) throw new APIError('BAD_REQUEST', { message: INVITE_INVALID, code: 'INVITE_INVALID' });
                if (ctx) claimedInvites.set(ctx, hash);
              }
              if (householdCode && users > 0 && settings.registration !== 'single_user') {
                const hash = await hashHouseholdCode(householdCode);
                const adminOnly = settings.registration === 'invite_only' && !hasInvite;
                // Household first, then the invite: the order accepting takes them in.
                const found = await repo.findUsableHouseholdInvite(tx, hash);
                const held = found && (await repo.lockHousehold(tx, found.householdId));
                if (held && (await repo.listMembers(tx, found.householdId)).length >= HOUSEHOLD_LIMITS.members) {
                  throw new APIError('BAD_REQUEST', { message: FULL, code: 'HOUSEHOLD_FULL' });
                }
                if (!(await repo.claimHouseholdInvite(tx, hash, { adminOnly })))
                  throw new APIError('BAD_REQUEST', {
                    message: HOUSEHOLD_CODE_REFUSED,
                    code: 'HOUSEHOLD_CODE_REFUSED',
                  });
                if (ctx) claimedHouseholds.set(ctx, hash);
                hasInvite ||= adminOnly;
              }
            });
            const admission = admitSignUp({ users, registration: settings.registration, selfSignUp, hasInvite });
            if (!admission.ok)
              throw new APIError('BAD_REQUEST', {
                message: admission.reason === 'closed' ? SIGN_UPS_CLOSED : INVITE_REQUIRED,
                code: admission.reason === 'closed' ? 'SIGN_UPS_CLOSED' : 'INVITE_REQUIRED',
              });
            if (admission.role === 'admin') {
              // The setup code is typed on the first-run form; a provider redirect can't carry it.
              if (oauth)
                throw new APIError('BAD_REQUEST', { message: OAUTH_FIRST_ACCOUNT, code: 'OAUTH_FIRST_ACCOUNT' });
              if (!opts.setupGate.check(ctx?.headers?.get(SETUP_CODE_HEADER))) {
                const locked = opts.setupGate.locked();
                // `code` lets the web app mark the setup-code field without matching message text.
                throw new APIError('BAD_REQUEST', {
                  message: locked ? SETUP_LOCKED : WRONG_SETUP_CODE,
                  code: locked ? 'SETUP_LOCKED' : 'WRONG_SETUP_CODE',
                });
              }
              return { data: { ...user, role: 'admin', emailVerified: true } };
            }
            // One admin per instance in Phase 1: admin-created accounts are plain users too.
            return { data: { ...user, role: 'user' } };
          },
          after: async (user: { id: string }, ctx: { path: string; headers?: Headers } | null): Promise<void> => {
            const claimed = ctx && claimedInvites.get(ctx);
            if (claimed) await repo.recordInviteUser(db, claimed, user.id);
            const household = ctx && claimedHouseholds.get(ctx);
            if (household) await repo.joinByClaimedInvite(db, household, user.id);
            if ((await repo.findUserRole(db, user.id)) === 'admin' && (await repo.demoteIfAdminTaken(db, user.id)))
              log.warn('a second first sign-up became a user', { userId: user.id });
          },
        },
        delete: {
          // The admin plugin's remove-user. The cascade would otherwise leave households with no owner.
          before: async (user: { id: string }): Promise<void> => {
            await releaseHouseholds(db, user.id);
            if (opts.deleteFiles) doomedFiles.set(user.id, await repo.listStorageKeysOf(db, user.id));
          },
          after: async (user: { id: string }): Promise<void> => {
            const keys = doomedFiles.get(user.id);
            doomedFiles.delete(user.id);
            if (keys?.length) await opts.deleteFiles?.(keys);
          },
        },
        update: {
          before: async (data: { name?: unknown }): Promise<void> => {
            if (typeof data.name === 'string' && data.name.length > 100)
              throw new APIError('BAD_REQUEST', { message: NAME_TOO_LONG });
          },
        },
      },
    },
  } satisfies BetterAuthOptions;
}

export type Auth = ReturnType<typeof betterAuth<ReturnType<typeof authConfig>>>;

export const createAuth = (db: Db, opts: AuthOptions): Auth => betterAuth(authConfig(db, opts));
