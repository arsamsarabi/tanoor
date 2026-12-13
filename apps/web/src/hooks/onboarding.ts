// The per-account welcome flag, on the server so it follows the cook to another device.
import type { Schemas } from '@tanoor/api-client';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/api';
import { useSession } from './session';

export type Onboarding = Schemas['Onboarding'];

/** A guard waits on this, so it gives up quickly and never retries. Once done it is not asked again. */
// biome-ignore lint/nursery/useExplicitType: TanStack infers the query's types from the options.
export const onboardingQuery = (userId: string) =>
  queryOptions({
    queryKey: ['me', 'onboarding', userId],
    queryFn: async (): Promise<Onboarding> =>
      unwrap(await api.GET('/me/onboarding', { signal: AbortSignal.timeout(3000) })),
    retry: false,
    staleTime: (query: { state: { data?: unknown } }): number =>
      (query.state.data as Onboarding | undefined)?.done ? Number.POSITIVE_INFINITY : 0,
  });

/**
 * Marks the welcome finished or skipped. The cache changes at once, so leaving never waits on the network or
 * bounces back; if the save fails the welcome is simply offered again another time.
 *
 *   const finish = useFinishWelcome();
 *   <Link to="/recipes/new" onClick={finish}>
 */
export function useFinishWelcome(): () => void {
  const qc = useQueryClient();
  const userId = useSession().data?.user.id;
  const save = useMutation({
    mutationFn: async (): Promise<Onboarding> => unwrap(await api.PUT('/me/onboarding', { body: { done: true } })),
    onError: (e: Error): void => console.error('welcome', e),
  });
  return (): void => {
    if (userId) qc.setQueryData(onboardingQuery(userId).queryKey, { done: true });
    save.mutate();
  };
}
