import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import type { Mail } from '../../../server/src/email/mailer';
import { sendPantryReminders } from './pantry-reminders';

describe.skipIf(!testDatabaseUrl)('pantry reminders', () => {
  let t: FreshDb;
  const mails: Mail[] = [];
  const deps = (): Parameters<typeof sendPantryReminders>[0] => ({
    db: t.db,
    sendMail: async (m) => void mails.push(m),
    appUrl: 'https://recipes.example.com',
  });
  const now = new Date('2027-01-01T07:00:00Z');
  const q = (sql: string, args: unknown[] = []): Promise<unknown> => t.pool.query(sql, args);
  const item = (id: string, list: string, name: string, expires: string | null): Promise<unknown> =>
    q('insert into shopping_list_items (id, list_id, name, expires) values ($1, $2, $3, $4)', [
      id,
      list,
      name,
      expires,
    ]);
  const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

  beforeAll(async () => {
    t = await freshDb();
    // ann: confirmed, 3 days. bo: confirmed, 3 days, member of ann's household. cy: not confirmed. di: off. ed: outsider.
    for (const [id, verified, days] of [
      ['ann', true, 3],
      ['bo', true, 3],
      ['cy', false, 3],
      ['di', true, null],
      ['ed', true, 3],
    ] as const) {
      await q('insert into users (id, name, email, email_verified) values ($1, $1, $2, $3)', [
        id,
        `${id}@example.com`,
        verified,
      ]);
      await q(
        "insert into user_preferences (user_id, suitable_for_diet, allergens, pantry_reminder_days) values ($1, '{}', '{}', $2)",
        [id, days],
      );
    }
    await q("insert into households (id, name) values ($1, 'Home')", [uuid(1)]);
    for (const u of ['ann', 'bo'])
      await q("insert into household_members (household_id, user_id, role) values ($1, $2, 'member')", [uuid(1), u]);
    for (const [n, owner] of [
      [10, 'ann'],
      [11, 'cy'],
      [12, 'ed'],
    ] as const)
      await q("insert into shopping_lists (id, owner_user_id, name, kind) values ($1, $2, 'Pantry', 'pantry')", [
        uuid(n),
        owner,
      ]);
    await q('insert into resource_grants (id, household_id, shopping_list_id) values ($1, $2, $3)', [
      uuid(2),
      uuid(1),
      uuid(10),
    ]);
    await item(uuid(100), uuid(10), 'Milk', '2027-01-03'); // within 3 days
    await item(uuid(101), uuid(10), 'Rice', '2027-02-01'); // too far
    await item(uuid(102), uuid(10), 'Old cheese', '2026-12-25'); // already expired: the badge only
    await item(uuid(103), uuid(11), 'Eggs', '2027-01-02'); // cy is unconfirmed
    await item(uuid(104), uuid(12), 'Ed’s jam', '2027-01-02'); // nobody else may see it
  });
  afterAll(() => t.drop());

  test('one digest each to confirmed opted-in cooks, naming only what they may see', async () => {
    expect(await sendPantryReminders(deps(), now)).toBe(3);
    expect(mails.map((m) => m.to).sort()).toEqual(['ann@example.com', 'bo@example.com', 'ed@example.com']);
    for (const m of mails.filter((x) => !x.to.startsWith('ed'))) {
      expect(m.text).toContain('Milk');
      expect(m.text).not.toMatch(/Rice|Old cheese|Eggs|jam/);
    }
    const ed = mails.find((m) => m.to.startsWith('ed'))?.text ?? '';
    expect(ed).toContain('jam');
    expect(ed).not.toContain('Milk');
    expect(mails.find((m) => m.to === 'bo@example.com')?.text).toContain("ann's pantry");
  });

  test('the same item is not mailed again; a new date is', async () => {
    mails.length = 0;
    expect(await sendPantryReminders(deps(), new Date('2027-01-02T07:00:00Z'))).toBe(0);
    await q("update shopping_list_items set expires = '2027-01-04' where id = $1", [uuid(100)]);
    expect(await sendPantryReminders(deps(), new Date('2027-01-02T07:00:00Z'))).toBe(2);
  });

  test('without SMTP nothing is sent or marked', async () => {
    await item(uuid(105), uuid(10), 'Butter', '2027-01-03');
    expect(await sendPantryReminders({ ...deps(), sendMail: undefined }, now)).toBe(0);
    const { rows } = (await q('select count(*)::int as n from pantry_reminder_sent where item_id = $1', [
      uuid(105),
    ])) as {
      rows: { n: number }[];
    };
    expect(rows[0]?.n).toBe(0);
  });
});
