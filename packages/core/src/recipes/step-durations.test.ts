import { expect, test } from 'bun:test';
import { findStepDurations } from './step-durations';

const secs = (t: string): number[] => findStepDurations(t).map((d) => d.seconds);

test('finds common phrasings', () => {
  expect(secs('Simmer for 10 minutes.')).toEqual([600]);
  expect(secs('Bake 20 mins')).toEqual([1200]);
  expect(secs('Rest 2 hrs')).toEqual([7200]);
  expect(secs('Whisk 90 seconds')).toEqual([90]);
  expect(secs('Cook 1½ hours')).toEqual([5400]);
  expect(secs('Cook 1 1/2 hours')).toEqual([5400]);
  expect(secs('Boil 25 minute')).toEqual([1500]);
});

test('fractions read whole: 1/2 hour is half an hour, and a thousands comma is no decimal', () => {
  expect(secs('Simmer 1/2 hour')).toEqual([1800]);
  expect(secs('Rest 3/4 hour')).toEqual([2700]);
  expect(secs('Cook 1 1/2 hours')).toEqual([5400]);
  expect(secs('Wait 1,000 min')).toEqual([]);
  expect(secs('Chill 2.5 hours')).toEqual([9000]);
});

test('"5 to 10 minutes" starts the shorter end', () => {
  expect(findStepDurations('Bake 5 to 10 minutes')).toEqual([{ text: '5 to 10 minutes', seconds: 300 }]);
});

test('a range starts the shorter end and keeps its label', () => {
  expect(findStepDurations('Fry 10-12 minutes')).toEqual([{ text: '10-12 minutes', seconds: 600 }]);
  expect(secs('Fry 10–12 minutes')).toEqual([600]);
});

test('several durations come in order; "1 hour 30 minutes" is two', () => {
  expect(secs('Sear 2 minutes, then roast 40 minutes')).toEqual([120, 2400]);
  expect(secs('Chill 1 hour 30 minutes')).toEqual([3600, 1800]);
});

test('ignores temperatures, words and zero', () => {
  expect(secs('Bake at 180 °C until golden')).toEqual([]);
  expect(secs('Leave for an hour')).toEqual([]);
  expect(secs('Add 2 handfuls of mint')).toEqual([]);
  expect(secs('Wait 0 minutes')).toEqual([]);
});
