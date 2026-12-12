import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { isAdmin, useSession, useUsage } from '@/hooks';
import { LockSignUps } from './UsagePanel';

/** For the admin only: a soft limit is close or passed. Nothing stops working; it is a heads-up. */
export function UsageNotice(): ReactElement | null {
  const { t } = useTranslation();
  const admin = isAdmin(useSession().data);
  const usage = useUsage(admin).data;
  if (!usage) return null;
  const warn = [
    ['accounts', usage.users.level],
    ['storage', usage.storage.level],
  ] as const;
  const hits = warn.filter(([, level]) => level !== 'ok');
  if (hits.length === 0) return null;
  return (
    <Alert>
      <AlertTitle>{t('usage.noticeTitle')}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        {hits.map(([meter, level]) => (
          <p key={meter}>{t(`usage.notice.${meter}.${level}`)}</p>
        ))}
        <p>
          <Link
            to="/admin/instance"
            className="rounded-sm underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            {t('usage.openSettings')}
          </Link>
        </p>
        <LockSignUps />
      </AlertDescription>
    </Alert>
  );
}
