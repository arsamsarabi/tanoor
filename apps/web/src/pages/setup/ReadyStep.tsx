import { IconArrowRight, IconLinkPlus } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkField, FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { type PublicInstance, useCreateInvite } from '@/hooks';

function Item({ title, children }: { readonly title: string; readonly children: ReactNode }): ReactElement {
  return (
    <section className="flex flex-col gap-2 border-t border-border pt-4">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function InviteItem(): ReactElement {
  const { t } = useTranslation();
  const { mutate, isPending, isError, data } = useCreateInvite();
  return (
    <Item title={t('setup.ready.inviteTitle')}>
      <p className="text-small text-muted-foreground">{t('setup.ready.inviteBody')}</p>
      <Button
        type="button"
        variant="outline"
        className="h-11 self-start px-4"
        disabled={isPending}
        onClick={() => mutate()}
      >
        <IconLinkPlus aria-hidden />
        {isPending ? t('invites.creating') : t('invites.create')}
      </Button>
      {isError ? <FormError message={t('invites.createError')} /> : null}
      {data ? (
        <>
          <p className="text-small">{t('invites.once')}</p>
          <CopyLinkField key={data.url} url={data.url} label={t('invites.link')} />
        </>
      ) : null}
    </Item>
  );
}

/** Step 3, optional: what's worth doing before other people arrive. Shows only what applies to this instance. */
export function ReadyStep({ instance }: { readonly instance: PublicInstance }): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <p className="text-small text-muted-foreground">{t('setup.ready.intro')}</p>
      {/* Only invite-only needs links, and only there can the People page revoke them. */}
      {instance.registration === 'invite_only' ? <InviteItem /> : null}
      {/* passwordReset is true exactly when the server has SMTP configured. */}
      {instance.passwordReset ? null : (
        <Item title={t('setup.ready.emailTitle')}>
          <p className="text-small text-muted-foreground">{t('setup.ready.emailBody')}</p>
        </Item>
      )}
      <Item title={t('setup.ready.backupTitle')}>
        <p className="text-small text-muted-foreground">{t('setup.ready.backupBody')}</p>
        <Link to="/admin/backup" className="flex min-h-11 items-center self-start font-medium underline">
          {t('setup.ready.backupLink')}
        </Link>
      </Item>
      <Button asChild className="h-11 w-full">
        <Link to="/recipes">
          {t('setup.ready.done')}
          <IconArrowRight aria-hidden className="rtl:rotate-180" />
        </Link>
      </Button>
    </div>
  );
}
