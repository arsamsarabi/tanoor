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

/** Names the instance and applies the purpose's preset, overwriting the five preset values. */
export async function onboard(db: Db, input: { name: string; purpose: Purpose }): Promise<Settings> {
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
  opts: { emailEnabled: boolean; requireEmailVerification: boolean },
): Promise<z.infer<typeof PublicInstance>> {
  const [s, users] = await Promise.all([getInstanceSettings(db), repo.countUsers(db)]);
  return {
    name: s.name,
    needsSetup: users === 0,
    onboarded: s.purpose !== null,
    registration: s.registration,
    exploreSignedOut: s.exploreSignedOut,
    reportButton: s.reportButton,
    passwordReset: opts.emailEnabled,
    emailVerification: opts.requireEmailVerification,
    features: s.features,
  };
}
