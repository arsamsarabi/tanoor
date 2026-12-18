import { IconEye, IconEyeOff, IconTrash } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, FormError, LoadError, Page, SectionTabs } from '@/components';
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
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  type CommentModerationItem,
  type ModerationItem,
  useCommentQueue,
  useModerate,
  useModerateComment,
  useModerationQueue,
} from '@/hooks';

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(iso));

function Item({ item }: { readonly item: ModerationItem }): ReactElement {
  const { t } = useTranslation();
  const moderate = useModerate();
  const [removing, setRemoving] = useState(false);
  const { recipe } = item;
  const act = (kind: 'hide' | 'unhide' | 'dismiss'): void => moderate.mutate({ id: recipe.id, kind });
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card md:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-section">
          <Link
            to="/recipes/$recipeId"
            params={{ recipeId: recipe.id }}
            className="rounded-sm underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            {recipe.name}
          </Link>
        </h2>
        <p className="text-small text-muted-foreground">
          {t('moderation.by', { name: recipe.ownerName })} · {t(`recipes.visibility.${recipe.visibility}`)}
          {item.hidden ? ` · ${t('moderation.hidden')}` : ''}
        </p>
        {recipe.description ? <p className="text-body">{recipe.description}</p> : null}
      </div>
      {item.reports.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-group text-muted-foreground">{t('moderation.reports', { count: item.openReports })}</h3>
          <ul className="flex flex-col gap-2">
            {item.reports.map((r, i: number) => (
              // A report has no public id: newest first, so its position is stable until the queue refreshes.
              <li key={i} className="text-small">
                <span className="font-semibold">{t(`moderation.reasons.${r.reason}`)}</span> · {formatDate(r.date)}
                {r.note ? <span className="block whitespace-pre-wrap text-muted-foreground">{r.note}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {moderate.isError ? <FormError message={t('moderation.actionError')} /> : null}
      <div className="flex flex-wrap gap-2">
        {item.hidden ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            disabled={moderate.isPending}
            onClick={() => act('unhide')}
          >
            <IconEye aria-hidden />
            {t('moderation.unhide')}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            disabled={moderate.isPending}
            onClick={() => act('hide')}
          >
            <IconEyeOff aria-hidden />
            {t('moderation.hide')}
          </Button>
        )}
        {item.openReports > 0 ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            disabled={moderate.isPending}
            onClick={() => act('dismiss')}
          >
            {t('moderation.dismiss')}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          disabled={moderate.isPending}
          onClick={() => setRemoving(true)}
        >
          <IconTrash aria-hidden />
          {t('moderation.remove')}
        </Button>
      </div>
      <AlertDialog open={removing} onOpenChange={setRemoving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('moderation.removeTitle', { name: recipe.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('moderation.removeBody', { name: recipe.ownerName })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4">{t('moderation.keep')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 px-4"
              onClick={() => moderate.mutate({ id: recipe.id, kind: 'remove' })}
            >
              <IconTrash aria-hidden />
              {t('moderation.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function CommentItem({ item }: { readonly item: CommentModerationItem }): ReactElement {
  const { t } = useTranslation();
  const moderate = useModerateComment();
  const { comment, recipe } = item;
  const act = (kind: 'hide' | 'unhide' | 'dismiss' | 'remove'): void => moderate.mutate({ id: comment.id, kind });
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card md:p-6">
      <div className="flex flex-col gap-1">
        <p className="text-small text-muted-foreground">
          {t('moderation.by', { name: comment.authorName })} ·{' '}
          <Link
            to="/recipes/$recipeId"
            params={{ recipeId: recipe.id }}
            className="rounded-sm underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            {t('moderation.onRecipe', { name: recipe.name })}
          </Link>
          {item.hidden ? ` · ${t('moderation.hidden')}` : ''}
        </p>
        <p className="whitespace-pre-wrap break-words">{comment.text}</p>
      </div>
      {item.reports.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-group text-muted-foreground">{t('moderation.reports', { count: item.openReports })}</h3>
          <ul className="flex flex-col gap-2">
            {item.reports.map((r, i: number) => (
              <li key={i} className="text-small">
                <span className="font-semibold">{t(`moderation.reasons.${r.reason}`)}</span> · {formatDate(r.date)}
                {r.note ? <span className="block whitespace-pre-wrap text-muted-foreground">{r.note}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {moderate.isError ? <FormError message={t('moderation.actionError')} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          disabled={moderate.isPending}
          onClick={() => act(item.hidden ? 'unhide' : 'hide')}
        >
          {item.hidden ? <IconEye aria-hidden /> : <IconEyeOff aria-hidden />}
          {item.hidden ? t('moderation.unhide') : t('moderation.hide')}
        </Button>
        {item.openReports > 0 ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            disabled={moderate.isPending}
            onClick={() => act('dismiss')}
          >
            {t('moderation.dismiss')}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          disabled={moderate.isPending}
          onClick={() => act('remove')}
        >
          <IconTrash aria-hidden />
          {t('moderation.remove')}
        </Button>
      </div>
    </li>
  );
}

function CommentQueue(): ReactElement | null {
  const { t } = useTranslation();
  const queue = useCommentQueue();
  // Quiet until a comment is reported or hidden: instances without social never show it.
  if (!queue.data?.length) return null;
  return (
    <section aria-labelledby="comment-queue" className="flex flex-col gap-4">
      <h2 id="comment-queue" className="font-heading text-section">
        {t('moderation.commentsTitle')}
      </h2>
      <p className="text-body text-muted-foreground">{t('moderation.commentsIntro')}</p>
      <ul className="flex flex-col gap-4">
        {queue.data.map((item: CommentModerationItem) => (
          <CommentItem key={item.comment.id} item={item} />
        ))}
      </ul>
    </section>
  );
}

function QueueSkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      {[1, 2].map((n: number) => (
        <SkeletonBlock key={n} className="h-40 rounded-xl" />
      ))}
    </ContentSkeleton>
  );
}

/** Admin only (the route's guard and the server both check): recipes people reported, and recipes you hid. */
export function ModerationPage(): ReactElement {
  const { t } = useTranslation();
  const queue = useModerationQueue();
  return (
    <Page title={t('nav.admin')} tabs={<SectionTabs section="admin" />}>
      <p className="text-body text-muted-foreground">{t('moderation.intro')}</p>
      {queue.data ? (
        queue.data.length === 0 ? (
          <EmptyState message={t('moderation.empty')} />
        ) : (
          <ul className="flex flex-col gap-4">
            {queue.data.map((item: ModerationItem) => (
              <Item key={item.recipe.id} item={item} />
            ))}
          </ul>
        )
      ) : queue.isError ? (
        <LoadError message={t('moderation.loadError')} onRetry={() => void queue.refetch()} />
      ) : (
        <QueueSkeleton />
      )}
      <CommentQueue />
    </Page>
  );
}
