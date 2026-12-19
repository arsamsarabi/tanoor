import { type Db, repo } from '@tanoor/db';
import type { MailContext } from './templates/layout';

/** The instance's name for a mail's header and footer. A failed lookup falls back to "Tanoor": mail still goes out. */
export async function mailContext(db: Db, appUrl: string): Promise<MailContext> {
  const instanceName = await repo
    .findInstanceSettings(db)
    .then((s) => s.instanceName)
    .catch(() => 'Tanoor');
  return { instanceName, appUrl };
}
