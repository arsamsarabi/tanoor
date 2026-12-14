// The meals of a day. schema.org has no term for one, so this is Tanoor's own vocabulary.
export const MEAL_SLOTS = ['breakfast', 'lunch', 'snack', 'dinner'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

/** A cook's choice for one slot: whether the planner offers it, and the time a new meal in it gets. */
export interface MealSlotSetting {
  slot: MealSlot;
  /** Local time, HH:MM. */
  time: string;
  shown: boolean;
}

export const DEFAULT_MEAL_SLOTS: readonly MealSlotSetting[] = [
  { slot: 'breakfast', time: '08:00', shown: true },
  { slot: 'lunch', time: '12:30', shown: true },
  { slot: 'snack', time: '15:30', shown: false },
  { slot: 'dinner', time: '19:00', shown: true },
];
