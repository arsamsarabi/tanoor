import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkField, LoadError, Page, SectionTabs } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { useCalendarConnections } from '@/hooks';
import { AppPasswords } from './AppPasswords';
import { CalendarTimeZone } from './CalendarTimeZone';
import { FeedLink } from './FeedLink';

/** Where calendar apps connect to the meal plan. */
export function CalendarPage(): ReactElement {
  const { t } = useTranslation();
  const { data, isError, refetch } = useCalendarConnections();
  return (
    <Page title={t('preferences.title')} tabs={<SectionTabs section="preferences" />}>
      {data ? (
        <>
          <SettingsCard title={t('calendarConnect.connect.title')} description={t('calendarConnect.connect.body')}>
            <CopyLinkField url={data.serverUrl} label={t('calendarConnect.connect.server')} />
            <CopyLinkField
              url={data.username}
              label={t('calendarConnect.connect.username')}
              action={t('calendarConnect.connect.copyUsername')}
            />
            <p className="text-small text-muted-foreground">{t('calendarConnect.connect.passwordHint')}</p>
            <p className="text-small text-muted-foreground">{t('calendarConnect.connect.reach')}</p>
          </SettingsCard>
          <AppPasswords passwords={data.appPasswords} />
          <FeedLink feed={data.feed} />
          <CalendarTimeZone timeZone={data.timeZone} />
          <p className="text-small text-muted-foreground">{t('calendarConnect.passwordNote')}</p>
        </>
      ) : isError ? (
        <LoadError message={t('calendarConnect.loadError')} onRetry={(): void => void refetch()} />
      ) : (
        <ContentSkeleton>
          <SkeletonBlock className="h-64 w-full" />
        </ContentSkeleton>
      )}
    </Page>
  );
}
