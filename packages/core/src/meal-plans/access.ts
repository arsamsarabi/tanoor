// Who may see or change a planned meal: the one place that decides it. A meal is on a person's own plan or
// on a household's; a household plan needs no grant, membership is enough.
import type { HouseholdRole } from '../households';

export type MealPlanAction = 'view' | 'edit';

const ALL: readonly MealPlanAction[] = ['view', 'edit'];

/** `role` is the viewer's role in the entry's household, undefined when they are not a member. */
export function mealPlanActions(
  entry: { ownerUserId: string | null; householdId: string | null },
  viewerUserId: string,
  role: HouseholdRole | undefined,
): readonly MealPlanAction[] {
  if (entry.householdId === null) return entry.ownerUserId === viewerUserId ? ALL : [];
  if (role === undefined) return [];
  return role === 'viewer' ? ['view'] : ALL;
}
