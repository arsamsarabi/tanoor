// Meal plan server state.
import type { Schemas } from '@tanoor/api-client';
import {
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type Meal = Schemas['MealEntry'];
export type MealInput = Schemas['MealEntryInput'];
export type MealPatch = Schemas['MealEntryPatch'];
export type MealSettings = Schemas['MealSettings'];
export type MealSlot = Meal['mealSlot'];
export type MealSlotSetting = MealSettings['slots'][number];

const ALL = ['meal-plan'] as const;
const refresh = (qc: QueryClient): Promise<unknown> => qc.invalidateQueries({ queryKey: ALL });

/** Your meals and your households', both days included. */
export const useMeals = (from: string, to: string): UseQueryResult<Meal[], ApiError> =>
  useQuery({
    queryKey: [...ALL, 'meals', from, to],
    queryFn: async (): Promise<Meal[]> => unwrap(await api.GET('/meal-plan', { params: { query: { from, to } } })),
  });

export const useMealSettings = (): UseQueryResult<MealSettings, ApiError> =>
  useQuery({
    queryKey: [...ALL, 'settings'],
    queryFn: async (): Promise<MealSettings> => unwrap(await api.GET('/meal-plan/settings')),
  });

export function useAddMeal(): UseMutationResult<Meal, ApiError, MealInput> {
  const qc = useQueryClient();
  return useMutation<Meal, ApiError, MealInput>({
    mutationFn: async (body: MealInput): Promise<Meal> => unwrap(await api.POST('/meal-plan/entries', { body })),
    onSuccess: () => refresh(qc),
  });
}

export function useChangeMeal(): UseMutationResult<Meal, ApiError, { id: string; patch: MealPatch }> {
  const qc = useQueryClient();
  return useMutation<Meal, ApiError, { id: string; patch: MealPatch }>({
    mutationFn: async ({ id, patch }: { id: string; patch: MealPatch }): Promise<Meal> =>
      unwrap(await api.PATCH('/meal-plan/entries/{id}', { params: { path: { id } }, body: patch })),
    // After a refusal too: a stale meal is replaced by the current one.
    onSettled: () => refresh(qc),
  });
}

export function useRemoveMeal(): UseMutationResult<void, ApiError, Meal> {
  const qc = useQueryClient();
  return useMutation<void, ApiError, Meal>({
    mutationFn: async ({ id, version }: Meal): Promise<void> => {
      unwrap(await api.DELETE('/meal-plan/entries/{id}', { params: { path: { id }, query: { version } } }));
    },
    onSettled: () => refresh(qc),
  });
}

export function useSaveMealSlots(): UseMutationResult<MealSettings, ApiError, MealSlotSetting[]> {
  const qc = useQueryClient();
  return useMutation<MealSettings, ApiError, MealSlotSetting[]>({
    mutationFn: async (slots: MealSlotSetting[]): Promise<MealSettings> =>
      unwrap(await api.PUT('/meal-plan/settings', { body: { slots } })),
    onSuccess: (saved: MealSettings) => qc.setQueryData([...ALL, 'settings'], saved),
  });
}
