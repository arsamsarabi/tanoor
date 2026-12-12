import { IconCloudOff } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Page } from '@/components/page';
import { Button } from '@/components/ui/button';

/** Stands in for a screen that writes or administers while there is no connection. */
export function NeedsConnection(): ReactElement {
  const { t } = useTranslation();
  return (
    <Page title={t('offline.needsConnection.title')}>
      <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6">
        <IconCloudOff aria-hidden className="size-6" />
        <p className="text-body">{t('offline.needsConnection.body')}</p>
        <Button asChild variant="outline" className="h-11 px-4">
          <Link to="/offline">{t('offline.needsConnection.link')}</Link>
        </Button>
      </div>
    </Page>
  );
}
