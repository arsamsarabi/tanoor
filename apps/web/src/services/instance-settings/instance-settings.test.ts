import { expect, test } from 'bun:test';
import type { Schemas } from '@tanoor/api-client';
import { draftOf, nameBlank, settingsPatch } from './instance-settings';

const saved: Schemas['InstanceSettings'] = {
  name: 'Tanoor',
  purpose: 'private_community',
  registration: 'invite_only',
  exploreSignedOut: false,
  reportButton: true,
  social: false,
  defaultMeasurement: 'metric',
  features: { subscriptions: false },
};

test('an unchanged draft gives an empty patch', () => {
  expect(settingsPatch(saved, draftOf(saved))).toEqual({});
});

test('only changed fields are sent, and the name is trimmed', () => {
  const draft = { ...draftOf(saved), registration: 'open' as const, name: '  Our kitchen ' };
  expect(settingsPatch(saved, draft)).toEqual({ registration: 'open', name: 'Our kitchen' });
});

test('a blank name is never sent, and nameBlank flags it', () => {
  expect(settingsPatch(saved, { ...draftOf(saved), name: '   ' })).toEqual({});
  expect(nameBlank({ ...draftOf(saved), name: '   ' })).toBe(true);
  expect(nameBlank(draftOf(saved))).toBe(false);
});

test('the default unit system is sent when it changes', () => {
  expect(settingsPatch(saved, { ...draftOf(saved), defaultMeasurement: 'imperial' })).toEqual({
    defaultMeasurement: 'imperial',
  });
});
