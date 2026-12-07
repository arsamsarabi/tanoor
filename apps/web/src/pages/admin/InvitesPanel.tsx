import { IconCopy, IconLinkOff, IconLinkPlus } from '@tabler/icons-react';
import { type FocusEvent, type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, FormError, LoadError } from '@/components';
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
import { Input } from '@/components/ui/input';
import { type Invite, useCreateInvite, useInvites, useRevokeInvite } from '@/hooks';

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(iso));
// Two invites made on one day need different accessible names.
const formatDateTime = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

/** The link exists only in this component's state, from creation until the admin leaves the page. */
function NewLink({ id, url }: { readonly id: string; readonly url: string }): ReactElement {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      setStatus('failed');
      input.current?.select();
    }
  };
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted p-3" data-invite={id}>
      <p className="text-sm">{t('invites.once')}</p>
      <div className="flex flex-wrap gap-2">
        <Input
          ref={input}
          readOnly
          aria-label={t('invites.link')}
          value={url}
          onFocus={(e: FocusEvent<HTMLInputElement>): void => e.currentTarget.select()}
          className="min-w-0 flex-1"
        />
        <Button type="button" variant="outline" className="h-11 px-4" onClick={() => void copy()}>
          <IconCopy aria-hidden />
          {t('invites.copy')}
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {status === 'copied' ? t('invites.copied') : null}
      </p>
      {status === 'failed' ? <FormError message={t('invites.copyError')} /> : null}
    </div>
  );
}

function InviteRow({
  invite,
  onRevoke,
}: {
  readonly invite: Invite;
  readonly onRevoke: (id: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const expired = !invite.usedAt && new Date(invite.expiresAt).getTime() < Date.now();
  const status = invite.usedAt
    ? invite.usedBy
      ? t('invites.usedBy', { name: invite.usedBy.name, date: formatDate(invite.usedAt) })
      : t('invites.used', { date: formatDate(invite.usedAt) })
    : expired
      ? t('invites.expired', { date: formatDate(invite.expiresAt) })
      : t('invites.unused');
  return (
    <li className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-border py-2 first:border-t-0">
      <div className="text-sm">
        <p className="font-medium">{status}</p>
        <p className="text-muted-foreground">
          {t('invites.created', { date: formatDate(invite.createdAt) })}
          {invite.usedAt || expired ? '' : ` · ${t('invites.expires', { date: formatDate(invite.expiresAt) })}`}
        </p>
      </div>
      {invite.usedAt || expired ? null : (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="destructive"
              className="h-11 px-4"
              aria-label={t('invites.revokeLabel', { date: formatDateTime(invite.createdAt) })}
            >
              <IconLinkOff aria-hidden />
              {t('invites.revoke')}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('invites.revokeTitle')}</AlertDialogTitle>
              <AlertDialogDescription>{t('invites.revokeBody')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-11 px-4">{t('invites.cancel')}</AlertDialogCancel>
              <AlertDialogAction variant="destructive" className="h-11 px-4" onClick={() => onRevoke(invite.id)}>
                <IconLinkOff aria-hidden />
                {t('invites.revoke')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  );
}

/** Admin-only. Lists invite metadata and makes new links; a link is shown in full once, right after creation. */
export function InvitesPanel(): ReactElement {
  const { t } = useTranslation();
  const { data, isError, refetch } = useInvites();
  const { mutate, isPending, isError: createFailed, data: created } = useCreateInvite();
  const revoke = useRevokeInvite();
  const heading = useRef<HTMLHeadingElement>(null);
  const [revoked, setRevoked] = useState(false);
  const onRevoke = (id: string): void => {
    setRevoked(false);
    revoke.mutate(id, {
      onSuccess: (): void => {
        // The revoked row is gone and took the focus with it: send it to the panel heading.
        setRevoked(true);
        heading.current?.focus();
      },
    });
  };
  return (
    // One more settings section, after the form's Save, so the gap marks it as separate.
    <section className="mt-12 flex flex-col gap-4 border-t pt-6">
      <h2
        ref={heading}
        tabIndex={-1}
        className="rounded-sm font-heading text-section outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {t('invites.title')}
      </h2>
      <div>
        <Button type="button" className="h-11 px-6" disabled={isPending} onClick={() => mutate()}>
          <IconLinkPlus aria-hidden />
          {isPending ? t('invites.creating') : t('invites.create')}
        </Button>
      </div>
      {createFailed ? <FormError message={t('invites.createError')} /> : null}
      {revoke.isError ? <FormError message={t('invites.revokeError')} /> : null}
      <p role="status" className="text-sm text-muted-foreground">
        {revoked ? t('invites.revoked') : null}
      </p>
      {created && data?.some((i: Invite) => i.id === created.invite.id) ? (
        <NewLink key={created.invite.id} id={created.invite.id} url={created.url} />
      ) : null}
      {data ? (
        data.length ? (
          <ul>
            {data.map((i: Invite) => (
              <InviteRow key={i.id} invite={i} onRevoke={onRevoke} />
            ))}
          </ul>
        ) : (
          // The action that fills it is Create invite link, just above.
          <EmptyState message={t('invites.none')} />
        )
      ) : isError ? (
        <LoadError message={t('invites.loadError')} onRetry={() => void refetch()} />
      ) : (
        <ContentSkeleton>
          {[1, 2].map((n: number) => (
            <div key={n} className="flex flex-col gap-2">
              <SkeletonBlock className="h-4 w-32" />
              <SkeletonBlock className="h-4 w-48" />
            </div>
          ))}
        </ContentSkeleton>
      )}
    </section>
  );
}
