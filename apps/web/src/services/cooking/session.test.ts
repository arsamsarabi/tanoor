import { expect, test } from 'bun:test';
import {
  type CookingSession,
  emptySession,
  MAX_TIMERS,
  parseSession,
  remainingMs,
  type SessionAction,
  servingsOf,
  sessionReducer,
  steppedFactor,
  timerStatus,
} from './session';

const run = (...actions: SessionAction[]): CookingSession => actions.reduce(sessionReducer, emptySession());
const add = (now = 1000, durationMs = 600_000, id = 't1'): SessionAction => ({
  type: 'addTimer',
  id,
  label: 'Simmer',
  durationMs,
  now,
});
const first = (s: CookingSession): NonNullable<CookingSession['timers'][number]> => {
  const t = s.timers[0];
  if (!t) throw new Error('no timer');
  return t;
};

test('a timer ends at start plus duration and counts from the clock, not from ticks', () => {
  const s = run(add(1000));
  expect(first(s).endsAt).toBe(601_000);
  expect(remainingMs(first(s), 301_000)).toBe(300_000);
  expect(timerStatus(first(s), 301_000)).toBe('running');
});

test('after a long sleep the timer reads done with nothing left, never negative', () => {
  const s = run(add(1000));
  const wake = 1000 + 60 * 60_000;
  expect(timerStatus(first(s), wake)).toBe('done');
  expect(remainingMs(first(s), wake)).toBe(0);
});

test('pause keeps what is left and resume carries on from it', () => {
  const s = run(add(0), { type: 'pauseTimer', id: 't1', now: 100_000 });
  expect(timerStatus(first(s), 9_999_999)).toBe('paused');
  expect(remainingMs(first(s), 9_999_999)).toBe(500_000);
  const r = sessionReducer(s, { type: 'resumeTimer', id: 't1', now: 200_000 });
  expect(first(r).endsAt).toBe(700_000);
});

test('reset makes it idle again; remove drops it; timers are independent; there is a cap', () => {
  const two = run(add(0, 60_000, 'a'), add(0, 90_000, 'b'), { type: 'pauseTimer', id: 'a', now: 10_000 });
  expect(two.timers.map((t) => timerStatus(t, 10_000))).toEqual(['paused', 'running']);
  const reset = sessionReducer(two, { type: 'resetTimer', id: 'a' });
  expect(timerStatus(reset.timers[0] as never, 10_000)).toBe('idle');
  expect(sessionReducer(reset, { type: 'removeTimer', id: 'a' }).timers.map((t) => t.id)).toEqual(['b']);
  const many = run(...Array.from({ length: MAX_TIMERS + 2 }, (_, i) => add(0, 1000, `t${i}`)));
  expect(many.timers).toHaveLength(MAX_TIMERS);
});

test('the reducer does not change its input', () => {
  const before = run(add(0));
  const snapshot = JSON.stringify(before);
  sessionReducer(before, { type: 'pauseTimer', id: 't1', now: 5 });
  sessionReducer(before, { type: 'toggleChecked', id: 'x' });
  expect(JSON.stringify(before)).toBe(snapshot);
});

test('ticking an ingredient toggles it', () => {
  const s = run(
    { type: 'toggleChecked', id: 'x' },
    { type: 'toggleChecked', id: 'y' },
    { type: 'toggleChecked', id: 'x' },
  );
  expect(s.checked).toEqual(['y']);
});

test('scale steps in whole servings with a yield, in halves without, and stays in range', () => {
  expect(servingsOf(1, 4)).toBe(4);
  expect(steppedFactor(1, 4, 1)).toBe(5 / 4);
  expect(steppedFactor(1, 4, -1)).toBe(3 / 4);
  expect(steppedFactor(1 / 4, 4, -1)).toBe(1 / 4);
  expect(steppedFactor(999 / 4, 4, 1)).toBe(999 / 4);
  expect(steppedFactor(1, null, 1)).toBe(1.5);
  expect(steppedFactor(0.5, null, -1)).toBe(0.5);
  expect(steppedFactor(20, null, 1)).toBe(20);
});

test('a stored session round-trips; corrupt, foreign or odd storage is ignored', () => {
  const s = run(add(0), { type: 'toggleChecked', id: 'x' }, { type: 'setFactor', factor: 2 });
  expect(parseSession(JSON.stringify(s))).toEqual(s);
  for (const raw of [null, '', '{', '[]', '{"version":2}', '{"version":1,"checked":[1],"factor":1,"timers":[]}']) {
    expect(parseSession(raw)).toEqual(emptySession());
  }
});

test('a stored session keeps its good timers and drops broken, repeated or impossible ones', () => {
  const good = { id: 'a', label: 'x', durationMs: 1000, endsAt: null, remainingMs: 1000 };
  const raw = JSON.stringify({
    version: 1,
    checked: ['i', 'i'],
    factor: 2,
    timers: [
      good,
      good,
      { ...good, id: 'b', remainingMs: -1 },
      { ...good, id: 'c', durationMs: 0 },
      { ...good, id: 'd', endsAt: 'soon' },
    ],
  });
  const s = parseSession(raw);
  expect(s.timers.map((t) => t.id)).toEqual(['a']);
  expect(s.checked).toEqual(['i']);
  expect(parseSession(JSON.stringify({ version: 1, checked: [], factor: null, timers: [] }))).toEqual(emptySession());
});
