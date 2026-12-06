// The Postgres connection. Schema, repositories and migrations arrive with P1-E01.
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

export type Db = NodePgDatabase;

export function createDb(url: string): { db: Db; pool: Pool } {
  const pool = new Pool({ connectionString: url });
  return { db: drizzle(pool, { casing: 'snake_case' }), pool };
}

/** Resolves when the database answers a trivial query; rejects when it can't be reached. */
export async function ping(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}
