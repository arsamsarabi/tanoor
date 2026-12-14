import { expect, test } from 'bun:test';
import { mealPlanActions } from './access';

test('a personal meal is its owner’s alone, whatever role the caller passes', () => {
  const mine = { ownerUserId: 'ann', householdId: null };
  expect(mealPlanActions(mine, 'ann', undefined)).toEqual(['view', 'edit']);
  expect(mealPlanActions(mine, 'bob', undefined)).toEqual([]);
  expect(mealPlanActions(mine, 'bob', 'owner')).toEqual([]);
});

test('a household meal: every member reads, all but viewers edit, others get nothing', () => {
  const ours = { ownerUserId: null, householdId: 'home' };
  for (const role of ['owner', 'admin', 'member'] as const) {
    expect(mealPlanActions(ours, 'bob', role)).toEqual(['view', 'edit']);
  }
  expect(mealPlanActions(ours, 'vic', 'viewer')).toEqual(['view']);
  expect(mealPlanActions(ours, 'eve', undefined)).toEqual([]);
});
