import { IconLogout, IconUserMinus } from '@tabler/icons-react';
import { canChangeRole, canRemove, HOUSEHOLD_ROLES, type HouseholdRole } from '@tanoor/core/households';
import { useNavigate } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { type HouseholdDetail, useRemoveMember, useSession, useSetMemberRole } from '@/hooks';
import { ConfirmAction } from './ConfirmAction';
import { householdError } from './household-error';

/** Who is in it, their roles, and leaving. */
export function MembersCard({ household }: { readonly household: HouseholdDetail }): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useSession().data?.user.id;
  const setRole = useSetMemberRole(household.id);
  const remove = useRemoveMember(household.id);
  const actor = household.roleName;
  const failed = setRole.error ?? remove.error;
  return (
    <SettingsCard title={t('households.members.title')} description={t('households.members.roles')}>
      {failed ? <FormError message={householdError(t, failed, undefined, 'households.errors.lastOwner')} /> : null}
      <ul className="flex flex-col divide-y">
        {household.member.map((m) => {
          const self = m.id === me;
          const options = HOUSEHOLD_ROLES.filter((r) => canChangeRole(actor, m.roleName, r));
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{self ? t('households.members.you', { name: m.name }) : m.name}</span>
                <span className="text-small text-muted-foreground">{t(`households.role.${m.roleName}`)}</span>
              </div>
              {options.length > 1 ? (
                <Select
                  value={m.roleName}
                  onValueChange={(roleName: string): void =>
                    setRole.mutate({ userId: m.id, roleName: roleName as HouseholdRole })
                  }
                >
                  <SelectTrigger aria-label={t('households.members.roleOf', { name: m.name })}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`households.role.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
              {self ? (
                <ConfirmAction
                  label={t('households.members.leave')}
                  title={t('households.members.leaveTitle', { name: household.name })}
                  body={t('households.members.leaveBody')}
                  icon={<IconLogout aria-hidden className="rtl:-scale-x-100" />}
                  onConfirm={() => remove.mutate(m.id, { onSuccess: (): void => void navigate({ to: '/households' }) })}
                />
              ) : canRemove(actor, m.roleName) ? (
                <ConfirmAction
                  label={t('households.members.remove')}
                  name={t('households.members.removeNamed', { name: m.name })}
                  title={t('households.members.removeTitle', { name: m.name })}
                  body={t('households.members.removeBody')}
                  icon={<IconUserMinus aria-hidden />}
                  onConfirm={() => remove.mutate(m.id)}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </SettingsCard>
  );
}
