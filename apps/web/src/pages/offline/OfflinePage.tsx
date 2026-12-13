import { IconDownload, IconTrash } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, LoadError, Page, SectionTabs } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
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
import { useInstall, useRemoveAllSaved, useRemoveSaved, useSavedRecipes, useSession, useStorageUsage } from '@/hooks';
import { toastSuccess } from '@/lib';
import { formatBytes, type Snapshot } from '@/services';

/** The removed item had focus and is gone: put it on the heading, where the screen reader starts over. */
const focusHeading = (): void => document.querySelector<HTMLElement>('[data-page-title]')?.focus();

const chip = 'inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-small text-secondary-foreground';

function SavedItem({ snapshot }: { readonly snapshot: Snapshot }): ReactElement {
  const { t, i18n } = useTranslation();
  const remove = useRemoveSaved();
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(snapshot.savedAt);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <Link
          to="/recipes/$recipeId"
          params={{ recipeId: snapshot.recipeId }}
          className="rounded-sm font-heading text-lg underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          {snapshot.recipe.name}
        </Link>
        <p className="flex flex-wrap items-center gap-2 text-small text-muted-foreground">
          <span className={chip}>{snapshot.pinned ? t('offline.kept') : t('offline.recent')}</span>
          {t('offline.savedOn', { date })}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        className="h-11 px-4"
        disabled={remove.isPending}
        aria-label={t('offline.removeLabel', { name: snapshot.recipe.name })}
        onClick={() =>
          remove.mutate(snapshot.recipeId, {
            onSuccess: (): void => {
              focusHeading();
              toastSuccess(t('offline.removed', { name: snapshot.recipe.name }));
            },
          })
        }
      >
        <IconTrash aria-hidden />
        {t('offline.remove')}
      </Button>
    </li>
  );
}

function RemoveAll(): ReactElement {
  const { t } = useTranslation();
  const removeAll = useRemoveAllSaved();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" className="h-11 self-start px-4">
          <IconTrash aria-hidden />
          {t('offline.removeAll')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('offline.removeAllTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('offline.removeAllBody')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-11 px-4">{t('offline.removeAllKeep')}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            className="h-11 px-4"
            onClick={() =>
              removeAll.mutate(undefined, {
                onSuccess: (): void => {
                  focusHeading();
                  toastSuccess(t('offline.removedAll'));
                },
              })
            }
          >
            <IconTrash aria-hidden />
            {t('offline.removeAll')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Install(): ReactElement {
  const { t } = useTranslation();
  const { canInstall, installed, install } = useInstall();
  return (
    <section aria-labelledby="install-title" className="flex flex-col gap-2">
      <h2 id="install-title" className="font-heading text-section">
        {t('offline.installTitle')}
      </h2>
      {installed ? (
        <p>{t('offline.installed')}</p>
      ) : canInstall ? (
        <Button type="button" className="h-11 self-start px-5" onClick={() => void install()}>
          <IconDownload aria-hidden />
          {t('offline.installButton')}
        </Button>
      ) : (
        // Where the browser never offers a prompt (iOS Safari) the only way is the share sheet.
        <p className="text-muted-foreground">{t('offline.installIos')}</p>
      )}
    </section>
  );
}

/** What this device keeps for offline use: remove one or all, the storage used, and install. Works online too. */
export function OfflinePage(): ReactElement {
  const { t } = useTranslation();
  const saved = useSavedRecipes();
  const usage = useStorageUsage();
  const session = useSession();
  // A signed-out visitor has no library, so this stays a page of its own for them.
  return (
    <Page
      title={session.data ? t('nav.library') : t('offline.title')}
      tabs={session.data ? <SectionTabs section="library" /> : null}
    >
      <p className="text-muted-foreground">{t('offline.intro')}</p>
      {saved.data ? (
        saved.data.length ? (
          <>
            <ul className="divide-y">
              {saved.data.map((s: Snapshot) => (
                <SavedItem key={s.recipeId} snapshot={s} />
              ))}
            </ul>
            <RemoveAll />
          </>
        ) : (
          <EmptyState
            message={t('offline.empty')}
            action={
              <>
                <p className="text-muted-foreground">{t('offline.emptyHelp')}</p>
                {session.isSuccess && !session.data ? (
                  <p className="text-muted-foreground">{t('offline.signInHint')}</p>
                ) : null}
              </>
            }
          />
        )
      ) : saved.isError ? (
        <LoadError message={t('offline.loadError')} onRetry={() => void saved.refetch()} />
      ) : (
        <ContentSkeleton>
          <SkeletonBlock className="h-14 w-full" />
          <SkeletonBlock className="h-14 w-full" />
        </ContentSkeleton>
      )}
      {usage.data ? (
        <p className="text-small text-muted-foreground">{t('offline.storage', { size: formatBytes(usage.data) })}</p>
      ) : null}
      <Install />
    </Page>
  );
}
