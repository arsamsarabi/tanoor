// The calendar server and feed over a real socket, with a real CalDAV client (tsdav) and raw requests.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { type FreshDb, freshDb, testDatabaseUrl } from '@tanoor/db/testing';
import { createDAVClient, type DAVCalendar } from 'tsdav';
import { type RecipeApi, recipeApi, recipeBody } from '@/testing';
import { DAV_LIMITS } from './dav-routes';
import { MAX_CALENDAR_EXTRA } from './store';

interface Meal {
  id: string;
  household: { id: string } | null;
  startDate: string;
  startTime: string;
  mealSlot: string;
  name: string;
  workFeatured: { id: string } | null;
  recipeYield: number | null;
  description: string | null;
}
interface Person {
  cookie: string;
  email: string;
  password: string;
  id: string;
}

const ZONE = 'Europe/London';
const PASSWORD = 'correct horse battery';

const ics = (uid: string, ...lines: string[]): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN', 'BEGIN:VEVENT', `UID:${uid}`, 'DTSTAMP:20270101T000000Z']
    .concat(lines, 'END:VEVENT', 'END:VCALENDAR', '')
    .join('\r\n');

describe.skipIf(!testDatabaseUrl)('calendar connections', () => {
  let t: FreshDb;
  let api: RecipeApi;
  let server: ReturnType<typeof Bun.serve>;
  let base = '';
  let ann: Person;
  let bob: Person;
  let vic: Person;
  let eve: Person;
  let home = '';
  let soup = '';

  const person = async (name: string): Promise<Person> => {
    const cookie = await api.signUp(name);
    const made = await api.call('POST', '/calendar-connections/app-passwords', cookie, { name, timeZone: ZONE });
    expect(made.status).toBe(201);
    const { password } = (await made.json()) as { password: string };
    const info = (await (await api.call('GET', '/calendar-connections', cookie)).json()) as { username: string };
    const { rows } = await t.pool.query('select id from users where email = $1', [info.username]);
    return { cookie, email: info.username, password, id: rows[0].id };
  };
  const basic = (p: Person, password = p.password): string =>
    `Basic ${Buffer.from(`${p.email}:${password}`).toString('base64')}`;
  const dav = (p: Person, method: string, path: string, body?: string, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { method, body, headers: { authorization: basic(p), ...headers } });
  const at = (p: Person, calendar: string, name = ''): string =>
    `/dav/calendars/${p.id}/${calendar}/${name ? `${name}.ics` : ''}`;
  const object = async (p: Person, calendar: string, name: string): Promise<{ ics: string; etag: string }> => {
    const res = await dav(p, 'GET', at(p, calendar, name));
    expect(res.status).toBe(200);
    return { ics: (await res.text()).replace(/\r\n /g, ''), etag: res.headers.get('etag') ?? '' };
  };
  const meals = async (p: Person): Promise<Meal[]> =>
    (await (await api.call('GET', '/meal-plan?from=2027-03-01&to=2027-04-15', p.cookie)).json()) as Meal[];
  const plan = async (p: Person, body: Record<string, unknown>): Promise<Meal> => {
    const res = await api.call('POST', '/meal-plan/entries', p.cookie, {
      startDate: '2027-03-01',
      mealSlot: 'dinner',
      ...body,
    });
    expect(res.status).toBe(201);
    return (await res.json()) as Meal;
  };
  const client = (p: Person) =>
    createDAVClient({
      serverUrl: `${base}/dav/`,
      credentials: { username: p.email, password: p.password },
      authMethod: 'Basic',
      defaultAccountType: 'caldav',
    });
  const SYNC = (token: string): string =>
    `<d:sync-collection xmlns:d="DAV:"><d:sync-token>${token}</d:sync-token><d:sync-level>1</d:sync-level><d:prop><d:getetag/></d:prop></d:sync-collection>`;
  const sync = async (p: Person, calendar: string, token = ''): Promise<{ body: string; token: string }> => {
    const res = await dav(p, 'REPORT', at(p, calendar), SYNC(token), { depth: '1' });
    expect(res.status).toBe(207);
    const body = await res.text();
    return { body, token: body.match(/<d:sync-token>([^<]+)</)?.[1] ?? '' };
  };
  const join = async (p: Person, roleName: string): Promise<void> => {
    const made = await api.call('POST', `/households/${home}/invites`, ann.cookie, { roleName });
    const { code } = (await made.json()) as { code: string };
    expect((await api.call('POST', '/household-invites/accept', p.cookie, { code })).status).toBe(200);
  };

  beforeAll(async () => {
    t = await freshDb();
    api = recipeApi(t);
    server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: api.app.fetch });
    base = `http://127.0.0.1:${server.port}`;
    ann = await person('Ann');
    bob = await person('Bob');
    vic = await person('Vic');
    eve = await person('Eve');
    home = ((await (await api.call('POST', '/households', ann.cookie, { name: 'Home' })).json()) as { id: string }).id;
    await join(bob, 'member');
    await join(vic, 'viewer');
    const made = await api.call('POST', '/recipes', ann.cookie, recipeBody({ name: 'Secret soup' }));
    soup = ((await made.json()) as { id: string }).id;
  });
  afterAll(async () => {
    await server.stop(true);
    await t.drop();
  });

  test('a calendar app discovers the server from .well-known and lists the calendars', async () => {
    const redirect = await fetch(`${base}/.well-known/caldav`, { redirect: 'manual' });
    expect([redirect.status, redirect.headers.get('location')]).toEqual([301, '/dav/']);
    const calendars = await (await client(ann)).fetchCalendars();
    expect(calendars.map((c: DAVCalendar) => c.displayName)).toEqual(['My meals', 'Home']);
  });

  test('a planned meal is an event in floating time, linked to the recipe in your own calendar', async () => {
    const meal = await plan(ann, { recipeId: soup, recipeYield: 2, description: 'Big pot' });
    const c = await client(ann);
    const [mine] = await c.fetchCalendars();
    const objects = await c.fetchCalendarObjects({ calendar: mine as DAVCalendar });
    const data = objects.map((o) => String(o.data).replace(/\r\n /g, '')).join();
    expect(data).toContain('SUMMARY:Secret soup');
    expect(data).toContain('DTSTART:20270301T190000\r\n');
    expect(data).toContain('DESCRIPTION:Big pot\\n\\nServings: 2');
    expect(data).toContain(`URL:http://localhost:3000/recipes/${soup}`);
    expect((await object(ann, 'mine', meal.id)).ics).toContain(`UID:${meal.id}`);
  });

  test('create, move, rename and delete from the app change the plan', async () => {
    const c = await client(ann);
    const [calendar] = (await c.fetchCalendars()) as [DAVCalendar];
    const made = await c.createCalendarObject({
      calendar,
      filename: 'from-phone.ics',
      iCalString: ics('phone-1', 'DTSTART:20270302T123000', 'DTEND:20270302T133000', 'SUMMARY:Leftovers'),
    });
    expect([made.status, made.headers.get('etag')]).toEqual([201, null]);
    const meal = async (name: string): Promise<Meal | undefined> => (await meals(ann)).find((m) => m.name === name);
    expect(await meal('Leftovers')).toMatchObject({
      startDate: '2027-03-02',
      startTime: '12:30',
      mealSlot: 'lunch',
      workFeatured: null,
    });

    const linked = await plan(ann, { startDate: '2027-03-03', recipeId: soup });
    const { etag } = await object(ann, 'mine', linked.id);
    const moved = await c.updateCalendarObject({
      calendarObject: {
        url: `${base}${at(ann, 'mine', linked.id)}`,
        etag,
        data: ics(
          linked.id,
          'DTSTART:20270304T081500',
          'SUMMARY:Breakfast soup',
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          'DESCRIPTION:soon',
          'TRIGGER:-PT1H',
          'END:VALARM',
        ),
      },
    });
    expect(moved.status).toBe(204);
    expect(await meal('Breakfast soup')).toMatchObject({
      startDate: '2027-03-04',
      startTime: '08:15',
      mealSlot: 'breakfast',
      workFeatured: { id: soup },
      recipeYield: null,
    });
    const after = await object(ann, 'mine', linked.id);
    expect(after.ics).toContain('BEGIN:VALARM');
    expect(after.etag).not.toBe(etag);

    const stale = await c.deleteCalendarObject({
      calendarObject: { url: `${base}${at(ann, 'mine', linked.id)}`, etag },
    });
    expect(stale.status).toBe(412);
    const gone = await c.deleteCalendarObject({
      calendarObject: { url: `${base}${at(ann, 'mine', linked.id)}`, etag: after.etag },
    });
    expect(gone.status).toBe(204);
    expect(await meal('Breakfast soup')).toBeUndefined();
    // The same UID twice, and a repeat, are refused.
    const twice = await dav(ann, 'PUT', at(ann, 'mine', 'other'), ics('phone-1', 'DTSTART:20270302T190000'));
    const repeat = ics('r', 'DTSTART:20270302T190000', 'RRULE:FREQ=DAILY');
    expect([twice.status, (await dav(ann, 'PUT', at(ann, 'mine', 'r'), repeat)).status]).toEqual([403, 403]);
  });

  test('a UTC time is shown on the person’s clock', async () => {
    const res = await dav(ann, 'PUT', at(ann, 'mine', 'z'), ics('z', 'DTSTART:20270401T180000Z', 'SUMMARY:Summer'));
    expect(res.status).toBe(201);
    expect((await meals(ann)).find((m) => m.name === 'Summer')).toMatchObject({ startTime: '19:00' });
  });

  test('the sync token reports changes and deletions, from the app or the web', async () => {
    const first = await sync(ann, 'mine');
    const meal = await plan(ann, { name: 'Synced' });
    const added = await sync(ann, 'mine', first.token);
    expect(added.body).toContain(`${meal.id}.ics`);
    expect(added.body).not.toContain('from-phone.ics');
    expect((await api.call('DELETE', `/meal-plan/entries/${meal.id}?version=1`, ann.cookie)).status).toBe(204);
    const removed = await sync(ann, 'mine', added.token);
    expect(removed.body).toMatch(new RegExp(`${meal.id}\\.ics</d:href><d:status>HTTP/1.1 404`));
    expect((await sync(ann, 'mine', removed.token)).body).not.toContain('.ics');
  });

  test('moving a meal to a household on the web moves the event between calendars', async () => {
    const meal = await plan(ann, { name: 'Mover' });
    const mine = await sync(ann, 'mine');
    const shared = await sync(ann, home);
    const res = await api.call('PATCH', `/meal-plan/entries/${meal.id}`, ann.cookie, { householdId: home, version: 1 });
    expect(res.status).toBe(200);
    expect((await sync(ann, 'mine', mine.token)).body).toContain('404');
    expect((await sync(ann, home, shared.token)).body).toContain(`${meal.id}.ics`);
    expect((await object(bob, home, meal.id)).ics).toContain('SUMMARY:Mover');
  });

  test('what a calendar app added stays behind when the meal moves to other readers', async () => {
    const event = ics('private', 'DTSTART:20270309T190000', 'X-HOME:my address');
    expect((await dav(ann, 'PUT', at(ann, 'mine', 'private'), event)).status).toBe(201);
    expect((await object(ann, 'mine', 'private')).ics).toContain('X-HOME:my address');
    const meal = (await meals(ann)).find((m) => m.startDate === '2027-03-09') as Meal;
    await api.call('PATCH', `/meal-plan/entries/${meal.id}`, ann.cookie, { householdId: home, version: 1 });
    expect((await object(bob, home, 'private')).ics).not.toContain('X-HOME');
  });

  test('hostile XML and names are refused without failing', async () => {
    const bomb = `<!DOCTYPE p [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;">]><d:propfind xmlns:d="DAV:"><d:prop><d:displayname>&b;</d:displayname></d:prop></d:propfind>`;
    const res = await dav(ann, 'PROPFIND', '/dav/', bomb, { depth: '0' });
    expect([207, 400]).toContain(res.status);
    expect((await res.text()).length).toBeLessThan(2000);
    expect((await dav(ann, 'GET', `${at(ann, 'mine')}%00.ics`)).status).toBe(404);
  });

  test('two creates of one new object at once: one wins', async () => {
    const put = () =>
      dav(ann, 'PUT', at(ann, 'mine', 'race'), ics('race', 'DTSTART:20270305T190000'), { 'if-none-match': '*' });
    const statuses = (await Promise.all([put(), put()])).map((r) => r.status).sort();
    expect(statuses).toEqual([201, 412]);
  });

  test('a household calendar follows the household’s rules', async () => {
    const meal = await plan(ann, { householdId: home, recipeId: soup });
    const event = ics('bobs', 'DTSTART:20270306T190000', 'SUMMARY:Bob cooks');
    expect((await dav(bob, 'PUT', at(bob, home, 'bobs'), event)).status).toBe(201);
    // The viewer reads and cannot write.
    expect((await object(vic, home, meal.id)).ics).toContain('SUMMARY:Secret soup');
    expect((await dav(vic, 'PUT', at(vic, home, 'vics'), ics('vics', 'DTSTART:20270306T190000'))).status).toBe(403);
    expect((await dav(vic, 'DELETE', at(vic, home, meal.id))).status).toBe(403);
    // A non-member finds no such calendar, and nobody reaches another person's address.
    expect((await dav(eve, 'GET', at(eve, home, meal.id))).status).toBe(404);
    expect((await dav(eve, 'PUT', at(eve, home, 'x'), event)).status).toBe(404);
    expect((await dav(eve, 'GET', at(ann, 'mine', meal.id))).status).toBe(404);
    expect((await dav(eve, 'GET', at(eve, 'mine', meal.id))).status).toBe(404);
  });

  test('a household event links only a Public recipe, and visibility changes its ETag', async () => {
    const meal = await plan(ann, { householdId: home, recipeId: soup, startDate: '2027-03-07' });
    const before = await object(ann, home, meal.id);
    expect(before.ics).not.toContain('URL:');
    await t.pool.query("update recipes set visibility = 'unlisted' where id = $1", [soup]);
    expect((await object(bob, home, meal.id)).ics).not.toContain('URL:');
    await t.pool.query("update recipes set visibility = 'public' where id = $1", [soup]);
    const open = await object(bob, home, meal.id);
    expect(open.ics).toContain(`/recipes/${soup}`);
    expect(open.etag).not.toBe(before.etag);
    // An app's own URL is never taken as the meal's recipe.
    const hostile = ics('u', 'DTSTART:20270308T190000', `URL:http://localhost:3000/recipes/${soup}`);
    expect((await dav(eve, 'PUT', at(eve, 'mine', 'u'), hostile)).status).toBe(201);
    expect((await meals(eve)).map((m) => m.workFeatured)).toEqual([null]);
    await t.pool.query("update recipes set visibility = 'private' where id = $1", [soup]);
  });

  test("the feed never carries another cook's Unlisted link, though their calendar app may", async () => {
    await t.pool.query("update recipes set visibility = 'unlisted' where id = $1", [soup]);
    const soon = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const meal = await plan(eve, { recipeId: soup, startDate: soon });
    expect((await object(eve, 'mine', meal.id)).ics).toContain(`/recipes/${soup}`);
    const feedOf = async (p: typeof eve): Promise<string> => {
      const made = await api.call('POST', '/calendar-connections/feed', p.cookie, { timeZone: ZONE });
      const { url } = (await made.json()) as { url: string };
      return (await fetch(`${base}${new URL(url).pathname}`)).text();
    };
    const feed = await feedOf(eve);
    expect(feed).toContain('BEGIN:VEVENT');
    expect(feed).not.toContain('URL:');
    await plan(ann, { recipeId: soup, startDate: soon });
    expect(await feedOf(ann)).toContain('URL:');
    await t.pool.query("update recipes set visibility = 'private' where id = $1", [soup]);
  });

  test('an app password opens /dav and nothing else, and a session does not open /dav', async () => {
    for (const headers of [
      { authorization: basic(ann) },
      { authorization: `Bearer ${ann.password}` },
      { 'x-api-key': ann.password },
    ] as Record<string, string>[]) {
      expect((await fetch(`${base}/api/meal-plan?from=2027-03-01&to=2027-03-02`, { headers })).status).toBe(401);
    }
    const session = await fetch(`${base}/dav/`, { method: 'PROPFIND', headers: { cookie: ann.cookie } });
    expect(session.status).toBe(401);
    const wrongLogin = await fetch(`${base}/dav/`, {
      method: 'PROPFIND',
      headers: { authorization: basic({ ...bob, password: ann.password }) },
    });
    expect(wrongLogin.status).toBe(401);
  });

  test('secrets are stored hashed and never listed', async () => {
    const { rows } = await t.pool.query('select secret_hash from calendar_credentials');
    for (const r of rows) expect(r.secret_hash).toMatch(/^[0-9a-f]{64}$/);
    const listed = await (await api.call('GET', '/calendar-connections', ann.cookie)).text();
    expect(listed).not.toContain(ann.password);
    expect(listed).not.toContain('secretHash');
  });

  test('a password is revoked by its owner only; banned accounts are refused', async () => {
    const list = async (p: Person): Promise<{ id: string }[]> =>
      ((await (await api.call('GET', '/calendar-connections', p.cookie)).json()) as { appPasswords: { id: string }[] })
        .appPasswords;
    const [mine] = await list(eve);
    expect((await api.call('DELETE', `/calendar-connections/app-passwords/${mine?.id}`, ann.cookie)).status).toBe(404);
    await t.pool.query('update users set banned = true where id = $1', [eve.id]);
    expect((await dav(eve, 'PROPFIND', '/dav/')).status).toBe(401);
    await t.pool.query('update users set banned = false where id = $1', [eve.id]);
    expect((await dav(eve, 'PROPFIND', '/dav/')).status).toBe(207);
    expect((await api.call('DELETE', `/calendar-connections/app-passwords/${mine?.id}`, eve.cookie)).status).toBe(204);
    expect((await dav(eve, 'PROPFIND', '/dav/')).status).toBe(401);
  });

  test('the feed is off until made, shows the planner in UTC, and stops when replaced or turned off', async () => {
    const make = async (p: Person): Promise<string> => {
      const res = await api.call('POST', '/calendar-connections/feed', p.cookie, { timeZone: ZONE });
      expect([res.status, res.headers.get('cache-control')]).toEqual([201, 'no-store']);
      return new URL(((await res.json()) as { url: string }).url).pathname;
    };
    expect((await fetch(`${base}/feeds/${'a'.repeat(43)}.ics`)).status).toBe(404);
    await plan(bob, { startDate: '2027-04-02', name: 'Bob alone' });
    const first = await make(bob);
    const feed = await (await fetch(`${base}${first}`)).text();
    expect(feed).toContain('SUMMARY:Bob alone');
    expect(feed).toContain('DTSTART:20270402T180000Z');
    expect(feed).toContain('SUMMARY:Bob cooks');
    expect(feed).not.toContain('SUMMARY:Leftovers');
    const second = await make(bob);
    expect((await fetch(`${base}${first}`)).status).toBe(404);
    expect((await fetch(`${base}${second}`)).status).toBe(200);
    expect((await api.call('DELETE', '/calendar-connections/feed', bob.cookie)).status).toBe(204);
    expect((await fetch(`${base}${second}`)).status).toBe(404);
  });

  test('leaving a household takes its meals out of the app and the feed', async () => {
    const res = await api.call('POST', '/calendar-connections/feed', vic.cookie, { timeZone: ZONE });
    const path = new URL(((await res.json()) as { url: string }).url).pathname;
    expect(await (await fetch(`${base}${path}`)).text()).toContain('Bob cooks');
    expect((await api.call('DELETE', `/households/${home}/members/${vic.id}`, vic.cookie)).status).toBe(204);
    expect(await (await fetch(`${base}${path}`)).text()).not.toContain('Bob cooks');
    expect((await dav(vic, 'PROPFIND', at(vic, home))).status).toBe(404);
  });

  test('changing the password disconnects calendar apps and the feed', async () => {
    const res = await api.call('POST', '/auth/change-password', vic.cookie, {
      currentPassword: PASSWORD,
      newPassword: 'another long password',
    });
    expect(res.status).toBe(200);
    expect((await dav(vic, 'PROPFIND', '/dav/')).status).toBe(401);
    const { rows } = await t.pool.query('select 1 from calendar_credentials where user_id = $1', [vic.id]);
    expect(rows).toHaveLength(0);
    // A failed change takes nothing away.
    const failed = await api.call('POST', '/auth/change-password', ann.cookie, {
      currentPassword: 'wrong password!',
      newPassword: 'another long password',
    });
    expect(failed.status).toBe(400);
    expect((await dav(ann, 'PROPFIND', '/dav/')).status).toBe(207);
  });

  test('the admin setting a password disconnects that person too', async () => {
    const res = await api.call('POST', '/auth/admin/set-user-password', ann.cookie, {
      userId: bob.id,
      newPassword: 'another long password',
    });
    expect(res.status).toBe(200);
    expect((await dav(bob, 'PROPFIND', '/dav/')).status).toBe(401);
  });

  test('a meal moved between calendars never lands on a live name or UID', async () => {
    const event = ics('shared-name', 'DTSTART:20270320T190000', 'SUMMARY:Twin');
    expect((await dav(ann, 'PUT', at(ann, 'mine', 'shared-name'), event)).status).toBe(201);
    expect((await dav(ann, 'PUT', at(ann, home, 'shared-name'), event)).status).toBe(201);
    const mine = (await meals(ann)).find((m) => m.startDate === '2027-03-20' && !m.household) as Meal;
    const moved = await api.call('PATCH', `/meal-plan/entries/${mine.id}`, ann.cookie, {
      householdId: home,
      version: 1,
    });
    expect(moved.status).toBe(200);
    const { rows } = await t.pool.query(
      'select name from meal_plan_changes where household_id = $1 and not deleted group by name having count(*) > 1',
      [home],
    );
    expect(rows).toHaveLength(0);
    expect((await object(ann, home, mine.id)).ics).toContain(`UID:${mine.id}`);
    expect((await object(ann, home, 'shared-name')).ics).toContain('UID:shared-name');
  });

  test('a meal name or a property XML cannot hold leaves the calendar readable', async () => {
    await plan(ann, { startDate: '2027-03-21', name: 'Bell\u0007 pie\uFFFF' });
    const nul = ics('nul', 'DTSTART:20270322T190000', 'X-A:a\u0000b');
    expect((await dav(ann, 'PUT', at(ann, 'mine', 'nul'), nul)).status).toBe(201);
    const query = `<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop></c:calendar-query>`;
    const out = await (await dav(ann, 'REPORT', at(ann, 'mine'), query, { depth: '1' })).text();
    expect(out).toContain('Bell pie');
    expect(out).toContain('X-A:ab');
    expect(out).not.toMatch(/[^\P{Cc}\r\n]|\uFFFF/u);
  });

  test('a calendar stops keeping extras once it holds enough of them', async () => {
    const zoe = await person('Zoe');
    const put = async (name: string, day: string): Promise<string> => {
      const event = ics(name, `DTSTART:202703${day}T190000`, `X-BIG:${'x'.repeat(9000)}`);
      expect((await dav(zoe, 'PUT', at(zoe, 'mine', name), event)).status).toBe(201);
      return (await object(zoe, 'mine', name)).ics;
    };
    expect(await put('first', '01')).toContain('X-BIG');
    await t.pool.query("update meal_plan_caldav set extra = repeat('x', $1) where uid = 'first'", [MAX_CALENDAR_EXTRA]);
    expect(await put('second', '02')).not.toContain('X-BIG');
  });

  test('signing out other devices, a revocation or a ban takes calendar secrets away', async () => {
    const held = async (p: Person): Promise<number> =>
      (await t.pool.query('select 1 from calendar_credentials where user_id = $1', [p.id])).rows.length;
    const pat = await person('Pat');
    expect((await api.call('POST', '/auth/revoke-other-sessions', pat.cookie, {})).status).toBe(200);
    expect(await held(pat)).toBe(0);
    const quin = await person('Quin');
    expect((await api.call('POST', '/auth/revoke-sessions', quin.cookie, {})).status).toBe(200);
    expect(await held(quin)).toBe(0);
    for (const [name, path] of [
      ['Rae', '/auth/admin/revoke-user-sessions'],
      ['Sam', '/auth/admin/ban-user'],
    ] as const) {
      const p = await person(name);
      expect((await api.call('POST', path, ann.cookie, { userId: p.id })).status).toBe(200);
      expect(await held(p)).toBe(0);
    }
  });

  test('a session signed in more than a day ago cannot make a secret', async () => {
    const old = await person('Ola');
    await t.pool.query("update sessions set created_at = now() - interval '25 hours' where user_id = $1", [old.id]);
    for (const path of ['app-passwords', 'feed']) {
      const body = { timeZone: ZONE, ...(path === 'feed' ? {} : { name: 'Late' }) };
      const res = await api.call('POST', `/calendar-connections/${path}`, old.cookie, body);
      expect([res.status, await res.text()]).toEqual([403, expect.stringContaining('sign in again')]);
    }
  });

  test('a household and an account can still be deleted, with their change logs', async () => {
    expect((await api.call('DELETE', `/households/${home}`, ann.cookie)).status).toBe(204);
    await t.pool.query('delete from users where id = $1', [bob.id]);
    const { rows } = await t.pool.query(
      'select 1 from meal_plan_changes where household_id = $1 or owner_user_id = $2',
      [home, bob.id],
    );
    expect(rows).toHaveLength(0);
  });

  test('wrong passwords are blocked without locking out the right one', async () => {
    const guess = (): Promise<Response> =>
      fetch(`${base}/dav/`, { method: 'PROPFIND', headers: { authorization: basic(ann, 'wrong') } });
    for (let i = 0; i < DAV_LIMITS.failures; i++) expect((await guess()).status).toBe(401);
    expect((await guess()).status).toBe(429);
    expect((await dav(ann, 'PROPFIND', '/dav/')).status).toBe(207);
  });

  test('wrong feed addresses are blocked without blocking a real one', async () => {
    const made = await api.call('POST', '/calendar-connections/feed', ann.cookie, { timeZone: ZONE });
    const path = new URL(((await made.json()) as { url: string }).url).pathname;
    const wrong = (): Promise<Response> => fetch(`${base}/feeds/${'b'.repeat(43)}.ics`);
    let status = 404;
    for (let i = 0; i <= 61 && status === 404; i++) status = (await wrong()).status;
    expect(status).toBe(429);
    expect((await fetch(`${base}${path}`)).status).toBe(200);
  });
});
