import { IconPin, IconPinFilled } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useSetPinned, useSnapshot } from '@/hooks';

/**
 * Keeps this recipe on the device (pinned: never evicted). Needs the snapshot an online open makes, so it
 * waits for that. Local only, so it works offline too.
 */
export function KeepOffline({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const snapshot = useSnapshot(recipeId);
  const setPinned = useSetPinned(recipeId);
  const pinned = snapshot.data?.pinned ?? false;
  const Icon = pinned ? IconPinFilled : IconPin;
  const waiting = !snapshot.data;
  return (
    <>
      <Button
        type="button"
        variant={pinned ? 'secondary' : 'outline'}
        className="h-11 px-4"
        aria-pressed={pinned}
        aria-describedby={waiting ? `keep-why-${recipeId}` : undefined}
        disabled={!snapshot.data || setPinned.isPending}
        onClick={() => setPinned.mutate(!pinned)}
      >
        <Icon aria-hidden />
        {t('offline.keep')}
      </Button>
      {/* A disabled control always says why (the snapshot is written after the recipe loads). */}
      {waiting ? (
        <p id={`keep-why-${recipeId}`} className="w-full text-small text-muted-foreground">
          {t('offline.keepWaiting')}
        </p>
      ) : null}
    </>
  );
}
