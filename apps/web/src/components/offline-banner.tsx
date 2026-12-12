import { IconCloudOff } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useOnline } from '@/hooks';

/** While offline: says edits need a connection and where the saved recipes are. The live region stays mounted so the change is announced. */
export function OfflineBanner(): ReactElement {
  const { t } = useTranslation();
  const online = useOnline();
  return (
    <div role="status">
      {online ? null : (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b bg-muted px-4 py-2 text-small text-foreground">
          <IconCloudOff aria-hidden className="size-4 shrink-0" />
          <span>{t('offline.banner')}</span>
          <Link
            to="/offline"
            className="inline-flex min-h-11 items-center rounded-sm underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            {t('offline.bannerLink')}
          </Link>
        </div>
      )}
    </div>
  );
}
