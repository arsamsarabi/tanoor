import { useTranslation } from 'react-i18next';
import { announce } from '@/lib/announce';
import { useToggleFavourite } from './recipe-organisation';

export interface FavouriteToggle {
  /** Hearts or un-hearts `recipe` (the opposite of how it is now) and tells screen readers the result. */
  readonly toggle: (recipe: { id: string; isFavourite: boolean }) => void;
  /** Whether this recipe's own toggle is in flight; other cards stay usable. */
  readonly isPending: (id: string) => boolean;
  readonly isError: boolean;
}

/** The heart for any list or page: optimistic, announced, with a per-recipe pending state. */
export function useFavouriteToggle(): FavouriteToggle {
  const { t } = useTranslation();
  const favourite = useToggleFavourite();
  return {
    toggle: (recipe: { id: string; isFavourite: boolean }): void => {
      const next = !recipe.isFavourite;
      favourite.mutate(
        { id: recipe.id, favourite: next },
        {
          onSuccess: (): void => announce(t(next ? 'organisation.favourite.added' : 'organisation.favourite.removed')),
          onError: (): void => announce(t('organisation.favourite.error')),
        },
      );
    },
    isPending: (id: string): boolean => favourite.isPending && favourite.variables?.id === id,
    isError: favourite.isError,
  };
}
