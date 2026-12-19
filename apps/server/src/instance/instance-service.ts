// The instance's settings: what the admin chooses, and what everyone can see.
import type { z } from '@hono/zod-openapi';
import { type Purpose, presetFor } from '@tanoor/core/instance';
import { type Db, repo } from '@tanoor/db';
import type { InstanceSettings, InstanceSettingsPatch, PublicInstance } from './schemas';

type Settings = z.infer<typeof InstanceSettings>;

const fromRow = ({ instanceName, ...rest }: repo.InstanceSettingsRow): Settings => ({ name: instanceName, ...rest });

export const getInstanceSettings = async (db: Db): Promise<Settings> => fromRow(await repo.findInstanceSettings(db));

export async function updateInstanceSettings(db: Db, patch: z.infer<typeof InstanceSettingsPatch>): Promise<Settings> {
  const { name, ...rest } = patch;
  return fromRow(
    await repo.updateInstanceSettings(db, { ...rest, ...(name === undefined ? {} : { instanceName: name }) }),
  );
}

/**
 * Names the instance and applies the purpose's preset, overwriting the five preset values.
 * Runs once: returns null when a purpose is already set, so a second run can't undo the admin's edits.
 */
// shortcut: check-then-write is not atomic; two simultaneous onboards by the one admin can both pass, upgrade if admins ever multiply.
export async function onboard(db: Db, input: { name: string; purpose: Purpose }): Promise<Settings | null> {
  if ((await repo.findInstanceSettings(db)).purpose !== null) return null;
  return fromRow(
    await repo.updateInstanceSettings(db, {
      instanceName: input.name,
      purpose: input.purpose,
      ...presetFor(input.purpose),
    }),
  );
}

export async function getPublicInstance(
  db: Db,
  opts: {
    emailEnabled: boolean;
    requireEmailVerification: boolean;
    captchaSiteKey?: string | undefined;
    passkeys: boolean;
    socialProviders: string[];
    viewCounts: boolean;
    aiImport: boolean;
  },
): Promise<z.infer<typeof PublicInstance>> {
  const [s, users] = await Promise.all([getInstanceSettings(db), repo.countUsers(db)]);
  return {
    name: s.name,
    needsSetup: users === 0,
    onboarded: s.purpose !== null,
    registration: s.registration,
    exploreSignedOut: s.exploreSignedOut,
    reportButton: s.reportButton,
    social: s.social,
    defaultMeasurement: s.defaultMeasurement,
    passwordReset: opts.emailEnabled,
    emailVerification: opts.requireEmailVerification,
    features: s.features,
    captchaSiteKey: opts.captchaSiteKey ?? null,
    passkeys: opts.passkeys,
    socialProviders: opts.socialProviders,
    viewCounts: opts.viewCounts,
    aiImport: opts.aiImport,
  };
}
