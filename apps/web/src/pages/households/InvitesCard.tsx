import { IconLinkOff, IconUserPlus } from '@tabler/icons-react';
import { canInviteAs, HOUSEHOLD_ROLES, type HouseholdRole } from '@tanoor/core/households';
import { type ChangeEvent, type FormEvent, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyLinkField, FormError, LoadError, TextField } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  type HouseholdDetail,
  type HouseholdInvite,
  useCreateHouseholdInvite,
  useHouseholdInvites,
  useInstance,
  useRevokeHouseholdInvite,
} from '@/hooks';
import { ConfirmAction } from './ConfirmAction';
import { householdError } from './household-error';

const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

/** For owners and admins: make an invite, and revoke unused ones. The code is shown once, here. */
export function InvitesCard({ household }: { readonly household: HouseholdDetail }): ReactElement {
  const { t } = useTranslation();
  const invites = useHouseholdInvites(household.id, true);
  const create = useCreateHouseholdInvite(household.id);
  const revoke = useRevokeHouseholdInvite(household.id);
  // The instance offers password reset exactly when it can send email.
  const canEmail = Boolean(useInstance().data?.passwordReset);
  const [roleName, setRoleName] = useState<HouseholdRole>('member');
  const [email, setEmail] = useState('');
  const roleId = useId();
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    create.mutate({ roleName, ...(canEmail && email ? { email } : {}) }, { onSuccess: (): void => setEmail('') });
  };
  const made = create.data;
  return (
    <SettingsCard title={t('households.invite.title')} description={t('households.invite.intro')}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor={roleId}>{t('households.invite.role')}</Label>
          <Select value={roleName} onValueChange={(r: string): void => setRoleName(r as HouseholdRole)}>
            <SelectTrigger id={roleId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HOUSEHOLD_ROLES.filter((r) => canInviteAs(household.roleName, r)).map((r) => (
                <SelectItem key={r} value={r}>
                  {t(`households.role.${r}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {canEmail ? (
          <TextField
            type="email"
            label={t('households.invite.email')}
            hint={t('households.invite.emailHint')}
            value={email}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => setEmail(e.target.value)}
          />
        ) : null}
        <Button type="submit" className="h-11 px-6 self-start" disabled={create.isPending}>
          <IconUserPlus aria-hidden />
          {t('households.invite.create')}
        </Button>
      </form>
      {create.isError ? <FormError message={householdError(t, create.error, 'households.errors.inviteLimit')} /> : null}
      {made ? (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-3">
          <p className="text-small" role="status">
            {made.emailed ? t('households.invite.sent', { email: made.invite.email }) : t('households.invite.once')}
          </p>
          <p>
            {t('households.join.code')}: <strong className="font-mono">{made.code}</strong>
          </p>
          <CopyLinkField url={made.url} label={t('households.invite.link')} />
        </div>
      ) : null}
      {revoke.isError ? <FormError message={t('households.saveError')} /> : null}
      {invites.data ? (
        <ul className="flex flex-col divide-y">
          {invites.data.map((i: HouseholdInvite) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="text-small">
                <p className="font-medium">
                  {t(`households.role.${i.roleName}`)}
                  {i.email ? ` · ${i.email}` : ''}
                </p>
                <p className="text-muted-foreground">
                  {t('households.invite.expires', { date: formatDate(i.expires) })}
                </p>
              </div>
              <ConfirmAction
                label={t('households.invite.revoke')}
                name={t('households.invite.revokeNamed', { date: formatDate(i.dateCreated) })}
                title={t('households.invite.revokeTitle')}
                body={t('households.invite.revokeBody')}
                icon={<IconLinkOff aria-hidden />}
                onConfirm={() => revoke.mutate(i.id, { onSuccess: (): void => create.reset() })}
              />
            </li>
          ))}
        </ul>
      ) : invites.isError ? (
        <LoadError message={t('households.invite.loadError')} onRetry={() => void invites.refetch()} />
      ) : (
        <ContentSkeleton>
          <SkeletonBlock className="h-11 w-full" />
        </ContentSkeleton>
      )}
    </SettingsCard>
  );
}
