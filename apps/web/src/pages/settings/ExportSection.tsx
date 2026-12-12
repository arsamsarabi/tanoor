import { IconDownload } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** Your own recipes as a downloadable bundle. A plain link: the browser saves the file and shows its progress. */
export function ExportSection(): ReactElement {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="export" className="flex flex-col gap-4 border-t pt-8">
      <h2 id="export" className="font-heading text-section">
        {t('preferences.export.title')}
      </h2>
      <p className="text-body text-muted-foreground">{t('preferences.export.body')}</p>
      <div className="flex flex-col items-start gap-2">
        <Button asChild className="h-11 px-6">
          <a href="/api/me/export" download>
            <IconDownload aria-hidden />
            {t('preferences.export.download')}
          </a>
        </Button>
        <p className="text-small text-muted-foreground">{t('preferences.export.hint')}</p>
      </div>
    </section>
  );
}
