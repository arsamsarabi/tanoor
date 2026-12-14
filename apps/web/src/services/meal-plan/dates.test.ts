import { expect, test } from 'bun:test';
import { addDays, addMonths, monthDays, weekDays } from './dates';

test('a week runs Monday to Sunday, whichever day you give', () => {
  // 10 January 2027 is a Sunday.
  expect(weekDays('2027-01-10')).toEqual(weekDays('2027-01-04'));
  expect(weekDays('2027-01-10')[0]).toBe('2027-01-04');
  expect(weekDays('2027-01-10')[6]).toBe('2027-01-10');
});

test('a month is covered by whole weeks', () => {
  const jan = monthDays('2027-01-15');
  expect([jan[0], jan.at(-1), jan.length]).toEqual(['2026-12-28', '2027-01-31', 35]);
  // February 2027 starts on a Monday and is exactly four weeks.
  expect(monthDays('2027-02-01')).toHaveLength(28);
  expect(monthDays('2027-08-01')).toHaveLength(42);
});

test('adding days and months crosses ends and clock changes', () => {
  expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addMonths('2027-01-31', 1)).toBe('2027-02-01');
  expect(addMonths('2027-01-31', -1)).toBe('2026-12-01');
});
