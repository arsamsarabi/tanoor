import { describe, expect, test } from 'bun:test';
import { ForbiddenError, ValidationError } from '../errors';
import { DEFAULT_MEAL_SLOTS } from '../meal-plans';
import { type CalendarMeal, readMealEvent, slotForTime, writeMealEvent, writeMealFeed } from './meal-event';

const meal: CalendarMeal = {
  uid: 'm1',
  startDate: '2027-07-04',
  startTime: '19:00:00',
  name: 'Soup, with; bread',
  recipeYield: 2,
  description: 'Use the big pot.\nAnd the lid.',
  url: 'https://tanoor.example/recipes/abc',
  dateModified: new Date('2027-07-01T10:00:00Z'),
  extra: null,
};
const read = (ics: string, timeZone = 'Europe/London'): ReturnType<typeof readMealEvent> =>
  readMealEvent(ics, { timeZone, limits: { name: 200, description: 1000 } });
const event = (...lines: string[]): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:x', ...lines, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');

describe('meal events', () => {
  test('a meal round-trips through its event, in floating time', () => {
    const ics = writeMealEvent(meal);
    expect(ics).toContain('DTSTART:20270704T190000\r\n');
    expect(ics).toContain('DTEND:20270704T200000\r\n');
    expect(read(ics)).toEqual({
      uid: 'm1',
      startDate: '2027-07-04',
      startTime: '19:00',
      name: meal.name,
      recipeYield: 2,
      description: meal.description,
      extra: null,
    });
  });

  test('a UTC time lands on the person’s clock; a zoned or floating one is taken as written', () => {
    expect(read(event('DTSTART:20270704T233000Z'), 'Europe/London')).toMatchObject({
      startDate: '2027-07-05',
      startTime: '00:30',
    });
    expect(read(event('DTSTART;TZID=Asia/Tehran:20270704T190000')).startTime).toBe('19:00');
    expect(read(event('DTSTART:20270704T190000')).startTime).toBe('19:00');
    expect(read(event('DTSTART;VALUE=DATE:20270704'))).toMatchObject({ startDate: '2027-07-04', startTime: null });
  });

  test('reminders and unknown properties are kept; invitations, attachments and links are not', () => {
    const got = read(
      event(
        'DTSTART:20270704T190000',
        'X-APPLE-THING:keep',
        'ATTENDEE:mailto:someone@example.com',
        'ATTACH:https://evil.example/x',
        'IMAGE;VALUE=URI:https://evil.example/i.png',
        'X-ALT-DESC;FMTTYPE=text/html:<a href="https://evil.example">old</a>',
        'URL:https://evil.example/recipes/1',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:r',
        'TRIGGER:-PT1H',
        'END:VALARM',
        'BEGIN:VALARM',
        'ACTION:EMAIL',
        'TRIGGER:-PT1H',
        'END:VALARM',
      ),
    );
    const out = writeMealEvent({ ...meal, url: null, extra: got.extra });
    expect(out).toContain('X-APPLE-THING:keep');
    expect(out.match(/BEGIN:VALARM/g)).toHaveLength(1);
    expect(out).not.toMatch(/ATTENDEE|ATTACH|evil|EMAIL/);
  });

  test('nothing reaching a stranger hides in an alarm, a group name or a control character', () => {
    const got = read(
      event(
        'DTSTART:20270704T190000',
        'item1.ATTENDEE:mailto:evil@example.com',
        'STYLED-DESCRIPTION:evil',
        'LINK:https://evil.example',
        'X-CR:a\rATTACH:https://evil.example/cr',
        'X-BAD:a\u0000b\u0001c\uFFFFd',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'TRIGGER:-PT1H',
        'LOCATION:evil',
        'BEGIN:VEVENT',
        'ATTENDEE:mailto:evil@example.com',
        'ORGANIZER:mailto:evil@example.com',
        'ATTACH:https://evil.example/nested',
        'END:VEVENT',
        'END:VALARM',
      ),
    );
    const out = writeMealEvent({ ...meal, url: null, extra: got.extra });
    expect(out).not.toMatch(/ATTENDEE|ORGANIZER|item1|STYLED|LINK|LOCATION|nested/);
    expect(out).not.toMatch(/\r(?!\n)|[^\P{Cc}\r\n]|\uFFFF/u);
    expect(out).toContain('X-BAD:abcd');
    expect(out).toContain('BEGIN:VALARM');
    expect(writeMealEvent({ ...meal, name: 'So\u0001up\uFFFF\uD800' })).toContain('SUMMARY:Soup\r\n');
  });

  test('every kept property and alarm survives, and every alarm property not allowed goes', () => {
    const alarm = ['BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT1H', 'ATTENDEE:mailto:a@x', 'ATTACH:u', 'END:VALARM'];
    const got = read(event('DTSTART:20270704T190000', 'X-A:1', 'X-B:2', 'X-C:3', ...alarm, ...alarm));
    const out = writeMealEvent({ ...meal, extra: got.extra });
    expect(out.match(/X-[ABC]:\d/g)).toHaveLength(3);
    expect(out.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(out).not.toMatch(/ATTENDEE|ATTACH/);
  });

  test('repeats, several events, tasks, rubbish and long text are refused', () => {
    expect(() => read(event('DTSTART:20270704T190000', 'RRULE:FREQ=DAILY'))).toThrow(ForbiddenError);
    const two = event('DTSTART:20270704T190000').replace(
      'END:VEVENT\r\n',
      'END:VEVENT\r\nBEGIN:VEVENT\r\nUID:y\r\nEND:VEVENT\r\n',
    );
    expect(() => read(two)).toThrow(ForbiddenError);
    expect(() => read('BEGIN:VCALENDAR\r\nBEGIN:VTODO\r\nUID:t\r\nEND:VTODO\r\nEND:VCALENDAR')).toThrow(ForbiddenError);
    expect(() => read('hello')).toThrow(ValidationError);
    expect(() => read(event('DTSTART:19000101T000000'))).toThrow(ValidationError);
    expect(() => read(event('DTSTART:20270704T190000', `SUMMARY:${'a'.repeat(201)}`))).toThrow(ForbiddenError);
  });

  test('the feed is in UTC from the person’s zone, across summer time', () => {
    const feed = writeMealFeed('Meals', [meal, { ...meal, uid: 'w', startDate: '2027-01-04' }], 'Europe/London');
    expect(feed).toContain('DTSTART:20270704T180000Z');
    expect(feed).toContain('DTSTART:20270104T190000Z');
    expect(feed).toContain('X-WR-CALNAME:Meals');
  });

  test('a moved meal takes the nearest offered slot', () => {
    expect(slotForTime('07:00', DEFAULT_MEAL_SLOTS)).toBe('breakfast');
    expect(slotForTime('13:00', DEFAULT_MEAL_SLOTS)).toBe('lunch');
    // Snack is hidden by default.
    expect(slotForTime('15:30', DEFAULT_MEAL_SLOTS)).toBe('lunch');
    expect(slotForTime('23:00', DEFAULT_MEAL_SLOTS)).toBe('dinner');
  });
});
