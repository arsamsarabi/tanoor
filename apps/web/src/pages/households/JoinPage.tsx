import { Link, useNavigate } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError, Page } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type Household, useAcceptHouseholdInvite, useSession } from '@/hooks';
import { householdError } from './household-error';

/** Where an emailed invite lands. Joining takes a press: opening the link alone does nothing. */
export function JoinPage({ code }: { readonly code: string | undefined }): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const session = useSession();
  const accept = useAcceptHouseholdInvite();

  const body = (): ReactElement => {
    if (!code) return <p>{t('households.join.noCode')}</p>;
    if (session.isError)
      return <LoadError message={t('households.join.sessionError')} onRetry={() => void session.refetch()} />;
    if (session.isPending)
      return (
        <ContentSkeleton>
          <SkeletonBlock className="h-11 w-full" />
        </ContentSkeleton>
      );
    if (!session.data)
      return (
        <>
          <p>{t('households.join.signedOut', { code })}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild className="h-11 px-6">
              <Link to="/sign-up" search={{ household: code }}>
                {t('households.join.createAccount')}
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-11 px-6">
              <Link to="/sign-in">{t('households.join.signIn')}</Link>
            </Button>
          </div>
        </>
      );
    return (
      <>
        <p>{t('households.join.confirm')}</p>
        {accept.isError ? (
          <FormError
            message={householdError(t, accept.error, 'households.errors.code', 'households.errors.alreadyMember')}
          />
        ) : null}
        <Button
          type="button"
          className="h-11 px-6 self-start"
          disabled={accept.isPending}
          onClick={() =>
            accept.mutate(code, {
              onSuccess: (h: Household): void =>
                void navigate({ to: '/households/$householdId', params: { householdId: h.id } }),
            })
          }
        >
          {t('households.join.submit')}
        </Button>
      </>
    );
  };
  return <Page title={t('households.join.title')}>{body()}</Page>;
}
