// Tells the server a shared recipe was read. Only a person who stays on the page counts: the page must be
// on screen for a few seconds in a row, so a quick bounce, a background tab and a crawler (which runs no
// script) never report. The server decides what counts (once per visitor per day, never the owner).
import { useEffect } from 'react';
import { api } from '@/api';
import type { Recipe } from './recipes';

/** How long the page must stay visible before it counts as read. */
export const VIEW_DWELL_MS = 5000;

/** Recipes already reported in this tab, so going back and forth does not send it again. */
const reported = new Set<string>();

/** Only a recipe someone else shared and that is open to everyone. `enabled` is the instance's switch. */
export const isCountable = (
  recipe: Pick<Recipe, 'isOwner' | 'hidden' | 'visibility'> | undefined,
  enabled: boolean,
): boolean =>
  Boolean(
    recipe &&
      enabled &&
      !recipe.isOwner &&
      !recipe.hidden &&
      (recipe.visibility === 'public' || recipe.visibility === 'unlisted'),
  );

export function useRecordView(recipe: Recipe | undefined, enabled: boolean): void {
  const id = recipe?.id;
  const countable = isCountable(recipe, enabled);
  useEffect(() => {
    if (!id || !countable || reported.has(id)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = (): void => {
      reported.add(id);
      // A lost report only loses a count; nothing is shown or retried.
      void api.POST('/views/recipes/{id}', { params: { path: { id } } }).catch((): void => undefined);
    };
    const arm = (): void => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') timer = setTimeout(send, VIEW_DWELL_MS);
    };
    document.addEventListener('visibilitychange', arm);
    arm();
    return (): void => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', arm);
    };
  }, [id, countable]);
}
