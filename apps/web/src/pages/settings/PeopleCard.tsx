import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsCard } from '@/components/settings-card';
import { Button } from '@/components/ui/button';
import { useBlock, useInstance, useSocial, useUnblock } from '@/hooks';

/** Who you follow, who follows you, and whom you blocked. Only while the instance has social on. */
export function PeopleCard(): ReactElement | null {
  const { t } = useTranslation();
  const on = Boolean(useInstance().data?.social);
  const social = useSocial(on);
  const block = useBlock();
  const unblock = useUnblock();
  if (!on || !social.data) return null;
  const { following, followers, followerCount, blocked } = social.data;
  return (
    <SettingsCard title={t('people.title')} description={t('people.intro')}>
      <section aria-labelledby="people-following" className="flex flex-col gap-2">
        <h3 id="people-following" className="font-heading text-group">
          {t('people.following')}
        </h3>
        {following.length ? (
          <ul className="flex flex-col gap-1">
            {following.map((f) => (
              <li key={f.handle}>
                <Button asChild variant="link" className="h-11 px-0">
                  <Link to="/u/$handle" params={{ handle: f.handle }}>
                    {f.name} <span className="text-muted-foreground">@{f.handle}</span>
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-muted-foreground">{t('people.followingNone')}</p>
        )}
      </section>
      <section aria-labelledby="people-followers" className="flex flex-col gap-2">
        <h3 id="people-followers" className="font-heading text-group">
          {t('people.followers')}
        </h3>
        <p className="text-small text-muted-foreground">
          {followerCount
            ? t(followerCount === 1 ? 'people.followersCountOne' : 'people.followersCountOther', {
                count: followerCount,
              })
            : t('people.followersNone')}
        </p>
        <ul className="flex flex-col gap-1">
          {followers.map((f) => (
            <li key={f.id} className="flex min-h-11 items-center justify-between gap-3">
              <span>{f.name}</span>
              <Button
                type="button"
                variant="ghost"
                className="h-11 px-4"
                aria-label={t('people.blockOne', { name: f.name })}
                disabled={block.isPending}
                onClick={(): void => block.mutate({ userId: f.id })}
              >
                {t('people.block')}
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="people-blocked" className="flex flex-col gap-2">
        <h3 id="people-blocked" className="font-heading text-group">
          {t('people.blocked')}
        </h3>
        {blocked.length ? (
          <ul className="flex flex-col gap-1">
            {blocked.map((b) => (
              <li key={b.id} className="flex min-h-11 items-center justify-between gap-3">
                <span>{b.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 px-4"
                  aria-label={t('people.unblockOne', { name: b.name })}
                  disabled={unblock.isPending}
                  onClick={(): void => unblock.mutate(b.id)}
                >
                  {t('people.unblock')}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-muted-foreground">{t('people.blockedNone')}</p>
        )}
      </section>
    </SettingsCard>
  );
}
