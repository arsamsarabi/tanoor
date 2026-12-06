// The instance's single settings row.
import { eq } from 'drizzle-orm';
import type { Executor } from '../client';
import { instanceSettings } from '../schema';

export type InstanceSettingsRow = Omit<typeof instanceSettings.$inferSelect, 'id' | 'updatedAt'>;

export async function findInstanceSettings(db: Executor): Promise<InstanceSettingsRow> {
  const [row] = await db.select().from(instanceSettings).where(eq(instanceSettings.id, 1));
  if (!row) throw new Error('instance_settings row is missing; did migrations run?');
  const { id: _id, updatedAt: _u, ...rest } = row;
  return rest;
}

export async function updateInstanceSettings(
  db: Executor,
  values: Partial<InstanceSettingsRow>,
): Promise<InstanceSettingsRow> {
  if (Object.keys(values).length > 0) await db.update(instanceSettings).set(values).where(eq(instanceSettings.id, 1));
  return findInstanceSettings(db);
}
