import { IconBrandGithub, IconBrandGoogle } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { type SocialProvider, useSignInWithProvider } from '@/hooks';

const ICONS = { google: IconBrandGoogle, github: IconBrandGithub } as const;
const KNOWN = (id: string): id is SocialProvider => id in ICONS;

/** "Continue with Google / GitHub" for the providers this Tanoor has set up; nothing when there are none. */
export function SocialButtons({
  providers,
  invite,
  household,
}: {
  readonly providers: readonly string[];
  readonly invite?: string | undefined;
  readonly household?: string | undefined;
}): ReactElement | null {
  const { t } = useTranslation();
  const start = useSignInWithProvider();
  const shown = providers.filter(KNOWN);
  if (shown.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {shown.map((provider: SocialProvider) => {
        const Icon = ICONS[provider];
        return (
          <Button
            key={provider}
            type="button"
            variant="outline"
            className="h-11 w-full"
            disabled={start.isPending}
            onClick={() => start.mutate({ provider, invite, household })}
          >
            <Icon aria-hidden />
            {t('auth.social.continue', { provider: t(`auth.social.${provider}`) })}
          </Button>
        );
      })}
      {start.isError ? (
        <p role="alert" className="text-small text-destructive">
          {t('auth.social.failed')}
        </p>
      ) : null}
      <p className="text-center text-small text-muted-foreground">{t('auth.social.or')}</p>
    </div>
  );
}
