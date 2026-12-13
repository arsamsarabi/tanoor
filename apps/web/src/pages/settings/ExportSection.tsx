import { IconDownload } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsCard } from '@/components/settings-card';
import { Button } from '@/components/ui/button';

/** Your own recipes as a downloadable bundle. A plain link: the browser saves the file and shows its progress. */
export function ExportSection(): ReactElement {
  const { t } = useTranslation();
  return (
    <SettingsCard title={t('preferences.export.title')} description={t('preferences.export.body')}>
      <div className="flex flex-col items-start gap-2">
        <Button asChild className="h-11 px-6">
          <a href="/api/me/export" download>
            <IconDownload aria-hidden />
            {t('preferences.export.download')}
          </a>
        </Button>
        <p className="text-small text-muted-foreground">{t('preferences.export.hint')}</p>
      </div>
    </SettingsCard>
  );
}
