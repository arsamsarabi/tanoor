import { IconHeart, IconHeartFilled } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * The heart on a recipe card (the guide's favourite button): a 44 px round target on the photo's top end, a toggle
 * named by what it does next. The filled heart is the state; colour never carries it alone.
 */
export function FavouriteButton({
  isFavourite,
  onToggle,
  pending = false,
}: {
  readonly isFavourite: boolean;
  readonly onToggle: () => void;
  /** This recipe's toggle is saving; it can't be pressed again meanwhile. */
  readonly pending?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-pressed={isFavourite}
      aria-label={t(isFavourite ? 'organisation.favourite.remove' : 'organisation.favourite.add')}
      disabled={pending}
      onClick={onToggle}
      className="absolute end-2 top-2 flex size-11 items-center justify-center rounded-full border bg-card text-foreground shadow-card outline-none transition-[scale] duration-150 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring active:scale-95 disabled:opacity-60 motion-reduce:active:scale-100"
    >
      {isFavourite ? <IconHeartFilled aria-hidden /> : <IconHeart aria-hidden />}
    </button>
  );
}
