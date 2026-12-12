// pg-boss's database adapter over a Drizzle executor, so a job can be enqueued inside the
// transaction that writes the row it is about (ARCH §8.4: transactional enqueue).
import { type SQL, sql } from 'drizzle-orm';
import type { Executor } from './client';

/** What pg-boss calls to run its own statements (its `IDatabase`). */
export interface RawSqlExecutor {
  // biome-ignore lint/suspicious/noExplicitAny: pg-boss's IDatabase types rows as any[].
  executeSql(text: string, values?: unknown[]): Promise<{ rows: any[] }>;
}

/**
 * Runs pg-boss's `$1`-style statements on `db` (a transaction, usually) with bound parameters.
 * @example await boss.send(JOB, payload, { db: rawSql(tx) });
 */
export function rawSql(db: Executor): RawSqlExecutor {
  return {
    async executeSql(text: string, values: unknown[] = []): Promise<{ rows: unknown[] }> {
      // split with a capture group alternates text and placeholder numbers: text, n, text, n, …, text.
      const chunks: SQL[] = text
        .split(/\$(\d+)/)
        .map((part, i) => (i % 2 === 0 ? sql.raw(part) : sql`${values[Number(part) - 1]}`));
      const result = await db.execute(sql.join(chunks));
      return { rows: result.rows };
    },
  };
}
