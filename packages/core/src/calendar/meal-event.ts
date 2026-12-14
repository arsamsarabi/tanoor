// A planned meal as an iCalendar event, and back. Pure: who may see or change a meal is decided by the
// caller, and so is the link (`url`), which is written but never read back.
//
// CalDAV events use floating times ("seven, wherever the calendar is read"). The read-only feed is read by
// services that may not handle floating times, so it is written in UTC from the person's time zone.
import ICAL from 'ical.js';
import { ForbiddenError, ValidationError } from '../errors';
import type { MealSlot, MealSlotSetting } from '../meal-plans';

export const EVENT_LIMITS = {
  /** A client's unused properties and alarms, in characters; more than this is not kept. */
  extra: 16_000,
  uid: 255,
} as const;

/** How long a meal shows for in a calendar. */
const MINUTES = 60;
const PRODID = '-//Tanoor//Meal plan//EN';
const SERVINGS = /(?:^|\n)Servings: (\d{1,5}(?:\.\d+)?)\s*$/;

/** Written from the meal, so a client's copy is not kept. */
const MANAGED = new Set([
  'uid',
  'dtstamp',
  'dtstart',
  'dtend',
  'duration',
  'summary',
  'description',
  'url',
  'last-modified',
  'created',
  'sequence',
]);
/**
 * Never kept: they could send invitations or point other members at a stranger's address. X-ALT-DESC is a
 * second, HTML description that would outlive a change to the first.
 */
const DROPPED = new Set([
  'attendee',
  'organizer',
  'attach',
  'method',
  'image',
  'conference',
  'x-alt-desc',
  'styled-description',
  'link',
]);
/** All an alarm keeps. */
const ALARM = new Set([
  'action',
  'trigger',
  'description',
  'duration',
  'repeat',
  'uid',
  'acknowledged',
  'x-wr-alarmuid',
  'x-apple-default-alarm',
]);

/**
 * Line breaks as `\n`, and no other control character, lone surrogate or non-character: they break the XML
 * around an event, and Postgres text holds no NUL.
 */
const printable = (s: string): string => s.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\t\n]|[\p{Cs}\uFFFE\uFFFF]/gu, '');

export interface CalendarMeal {
  uid: string;
  /** YYYY-MM-DD. */
  startDate: string;
  /** HH:MM or HH:MM:SS, local. */
  startTime: string;
  name: string;
  recipeYield: number | null;
  description: string | null;
  /** The recipe, only where this calendar's readers may follow it. */
  url: string | null;
  dateModified: Date;
  /** What `readMealEvent` returned as `extra`. */
  extra: string | null;
}

export interface MealEvent {
  uid: string;
  /** YYYY-MM-DD. */
  startDate: string;
  /** HH:MM, or null for an all-day event. */
  startTime: string | null;
  name: string;
  recipeYield: number | null;
  description: string | null;
  extra: string | null;
}

const plainStart = (meal: CalendarMeal): Temporal.PlainDateTime =>
  Temporal.PlainDateTime.from(`${meal.startDate}T${meal.startTime}`);

const floating = (t: Temporal.PlainDateTime): ICAL.Time =>
  ICAL.Time.fromData({
    year: t.year,
    month: t.month,
    day: t.day,
    hour: t.hour,
    minute: t.minute,
    second: t.second,
  });

/** The description an event shows: the meal's note, then its servings. */
const describe = (meal: CalendarMeal): string =>
  [meal.description, meal.recipeYield === null ? null : `Servings: ${meal.recipeYield}`].filter(Boolean).join('\n\n');

function vevent(meal: CalendarMeal, uid: string, start: ICAL.Time, end: ICAL.Time): ICAL.Component {
  const c = new ICAL.Component('vevent');
  c.addPropertyWithValue('uid', uid);
  c.addPropertyWithValue('dtstamp', ICAL.Time.fromJSDate(meal.dateModified, true));
  c.addPropertyWithValue('dtstart', start);
  c.addPropertyWithValue('dtend', end);
  c.addPropertyWithValue('summary', printable(meal.name));
  const description = printable(describe(meal));
  if (description) c.addPropertyWithValue('description', description);
  if (meal.url) c.addPropertyWithValue('url', meal.url);
  return c;
}

function calendar(events: readonly ICAL.Component[], name?: string): string {
  const cal = new ICAL.Component('vcalendar');
  cal.addPropertyWithValue('version', '2.0');
  cal.addPropertyWithValue('prodid', PRODID);
  if (name) {
    cal.addPropertyWithValue('method', 'PUBLISH');
    cal.addPropertyWithValue('x-wr-calname', name);
    cal.addPropertyWithValue('x-published-ttl', 'PT1H');
  }
  for (const e of events) cal.addSubcomponent(e);
  return `${cal.toString()}\r\n`;
}

/** One meal as a CalDAV object. */
export function writeMealEvent(meal: CalendarMeal): string {
  const start = plainStart(meal);
  const event = vevent(meal, meal.uid, floating(start), floating(start.add({ minutes: MINUTES })));
  if (meal.extra) {
    const kept = new ICAL.Component(ICAL.parse(meal.extra));
    // Copies: adding moves it out of `kept`, and looping over the live list would skip every other one.
    for (const p of [...kept.getAllProperties()]) event.addProperty(p);
    for (const sub of [...kept.getAllSubcomponents()]) event.addSubcomponent(sub);
  }
  return calendar([event]);
}

/** A subscription calendar of many meals, in UTC. Clients' own extras are left out. */
export function writeMealFeed(name: string, meals: readonly CalendarMeal[], timeZone: string): string {
  const utc = (t: Temporal.PlainDateTime): ICAL.Time =>
    ICAL.Time.fromJSDate(new Date(t.toZonedDateTime(timeZone).epochMilliseconds), true);
  return calendar(
    meals.map((meal) => {
      const start = plainStart(meal);
      return vevent(meal, meal.uid, utc(start), utc(start.add({ minutes: MINUTES })));
    }),
    name,
  );
}

const two = (n: number): string => String(n).padStart(2, '0');

function startOf(event: ICAL.Component, timeZone: string): { startDate: string; startTime: string | null } {
  const property = event.getFirstProperty('dtstart');
  const value = property?.getFirstValue();
  if (!property || !(value instanceof ICAL.Time)) throw new ValidationError('The event has no start');
  let at = Temporal.PlainDateTime.from(
    {
      year: value.year,
      month: value.month,
      day: value.day,
      hour: value.hour,
      minute: value.minute,
    },
    { overflow: 'reject' },
  );
  // A UTC time is an instant: show it on the person's clock. Floating and zoned times are taken as written.
  const tzid = String(property.getParameter('tzid') ?? '');
  if (!value.isDate && (value.zone?.tzid === 'UTC' || /^(etc\/)?(utc|gmt)$/i.test(tzid))) {
    at = at.toZonedDateTime('UTC').withTimeZone(timeZone).toPlainDateTime();
  }
  if (at.year < 2000 || at.year > 2199) throw new ValidationError('That date is out of range');
  return {
    startDate: at.toPlainDate().toString(),
    startTime: value.isDate ? null : `${two(at.hour)}:${two(at.minute)}`,
  };
}

const clean = (value: unknown): string => printable(String(value ?? '')).trim();

function extraOf(event: ICAL.Component): string | null {
  const kept = new ICAL.Component('vevent');
  // Copies here and below: adding and removing change the lists being read.
  for (const p of [...event.getAllProperties()]) {
    // A dot is a group prefix (`item1.ATTENDEE`), which would slip past the names below.
    if (!MANAGED.has(p.name) && !DROPPED.has(p.name) && !p.name.includes('.')) kept.addProperty(p);
  }
  for (const alarm of [...event.getAllSubcomponents('valarm')]) {
    const action = String(alarm.getFirstPropertyValue('action') ?? '').toUpperCase();
    // Email and procedure alarms reach outside the calendar.
    if (action !== 'DISPLAY' && action !== 'AUDIO') continue;
    alarm.removeAllSubcomponents();
    for (const p of [...alarm.getAllProperties()]) if (!ALARM.has(p.name)) alarm.removeProperty(p);
    kept.addSubcomponent(alarm);
  }
  if (!kept.getAllProperties().length && !kept.getAllSubcomponents().length) return null;
  const text = kept.toString();
  return text.length > EVENT_LIMITS.extra ? null : text;
}

/**
 * Reads a calendar app's write. Throws ValidationError when it is not one readable event, ForbiddenError
 * for what a meal cannot be (a repeat, a task). `limits` are the meal plan's own.
 */
export function readMealEvent(
  ics: string,
  { timeZone, limits }: { timeZone: string; limits: { name: number; description: number } },
): MealEvent {
  let root: ICAL.Component;
  try {
    // A bare CR or other control character would otherwise be kept in an unknown property and served back.
    root = new ICAL.Component(ICAL.parse(ics.replace(/\r(?!\n)|[^\P{Cc}\t\r\n]|[\p{Cs}\uFFFE\uFFFF]/gu, '')));
  } catch {
    throw new ValidationError('Not a readable iCalendar file');
  }
  if (root.name !== 'vcalendar') throw new ValidationError('Expected one VCALENDAR');
  const events = root.getAllSubcomponents('vevent');
  const [event] = events;
  if (!event) throw new ForbiddenError('This calendar holds meals only');
  if (events.length > 1 || ['rrule', 'rdate', 'recurrence-id'].some((p) => event.hasProperty(p))) {
    throw new ForbiddenError('A meal cannot repeat');
  }
  try {
    const uid = clean(event.getFirstPropertyValue('uid'));
    if (!uid || uid.length > EVENT_LIMITS.uid)
      throw new ValidationError('The event needs a UID of up to 255 characters');
    const name = clean(event.getFirstPropertyValue('summary')).replace(/\s+/g, ' ') || 'Meal';
    let description = clean(event.getFirstPropertyValue('description'));
    let recipeYield: number | null = null;
    const servings = SERVINGS.exec(description);
    const n = Number(servings?.[1]);
    if (servings && n > 0 && n <= 10_000) {
      recipeYield = n;
      description = description.slice(0, servings.index).trim();
    }
    if (name.length > limits.name) throw new ForbiddenError(`A title can be up to ${limits.name} characters`);
    if (description.length > limits.description) {
      throw new ForbiddenError(`Notes can be up to ${limits.description} characters`);
    }
    return {
      uid,
      ...startOf(event, timeZone),
      name,
      recipeYield,
      description: description || null,
      extra: extraOf(event),
    };
  } catch (err) {
    if (err instanceof ValidationError || err instanceof ForbiddenError) throw err;
    throw new ValidationError('The event has a value that cannot be read');
  }
}

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** The meal of the day a time falls in: the one whose usual time is nearest, earlier on a tie. */
export function slotForTime(time: string, slots: readonly MealSlotSetting[]): MealSlot {
  const offered = slots.filter((s) => s.shown).sort((a, b) => minutesOf(a.time) - minutesOf(b.time));
  const at = minutesOf(time);
  let best: MealSlotSetting | undefined;
  for (const s of offered) {
    if (!best || Math.abs(minutesOf(s.time) - at) < Math.abs(minutesOf(best.time) - at)) best = s;
  }
  return best?.slot ?? 'dinner';
}
