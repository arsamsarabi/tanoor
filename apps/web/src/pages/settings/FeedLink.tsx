import { IconLink, IconLinkOff, IconRefresh } from '@tabler/icons-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkField, FormError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { type CalendarConnections, useCreateFeedLink, useRemoveFeedLink } from '@/hooks';
import { formatDay } from '@/services';

function Confirm({
  trigger,
  title,
  body,
  action,
  onConfirm,
}: {
  readonly trigger: ReactNode;
  readonly title: string;
  readonly body: string;
  readonly action: string;
  readonly onConfirm: () => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 px-4">{t('calendarConnect.cancel')}</AlertDialogCancel>
          <AlertDialogAction className="h-11 px-4" onClick={onConfirm}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The read-only subscription link: off until turned on; its address shows only when it is made. */
export function FeedLink({ feed }: { readonly feed: CalendarConnections['feed'] }): ReactElement {
  const { t } = useTranslation();
  const create = useCreateFeedLink();
  const remove = useRemoveFeedLink();
  const busy = create.isPending || remove.isPending;
  return (
    <SettingsCard title={t('calendarConnect.feed.title')} description={t('calendarConnect.feed.body')}>
      <p className="text-small">
        {feed
          ? t('calendarConnect.feed.on', { date: formatDay(feed.dateCreated.slice(0, 10), { dateStyle: 'medium' }) })
          : t('calendarConnect.feed.off')}
      </p>
      <div className="flex flex-wrap gap-2">
        {feed ? (
          <>
            <Confirm
              trigger={
                <Button type="button" variant="outline" className="h-11 px-5" disabled={busy}>
                  <IconRefresh aria-hidden />
                  {t('calendarConnect.feed.replace')}
                </Button>
              }
              title={t('calendarConnect.feed.replaceTitle')}
              body={t('calendarConnect.feed.replaceBody')}
              action={t('calendarConnect.feed.replace')}
              onConfirm={(): void => create.mutate()}
            />
            <Confirm
              trigger={
                <Button type="button" variant="destructive" className="h-11 px-5" disabled={busy}>
                  <IconLinkOff aria-hidden />
                  {t('calendarConnect.feed.remove')}
                </Button>
              }
              title={t('calendarConnect.feed.removeTitle')}
              body={t('calendarConnect.feed.removeBody')}
              action={t('calendarConnect.feed.remove')}
              onConfirm={(): void => remove.mutate(undefined, { onSuccess: () => create.reset() })}
            />
          </>
        ) : (
          <Button type="button" className="h-11 px-5" disabled={busy} onClick={(): void => create.mutate()}>
            <IconLink aria-hidden />
            {t('calendarConnect.feed.create')}
          </Button>
        )}
      </div>
      {create.isError || remove.isError ? (
        <FormError message={create.error?.message || t('calendarConnect.feed.error')} />
      ) : null}
      {create.data ? (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-3">
          <p className="text-small">{t('calendarConnect.feed.once')}</p>
          <CopyLinkField url={create.data} label={t('calendarConnect.feed.url')} />
        </div>
      ) : null}
    </SettingsCard>
  );
}
