import { IconBrandGithub, IconBrandGoogle, IconUnlink } from '@tabler/icons-react';
import { type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError } from '@/components';
import { SettingsCard } from '@/components/settings-card';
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
import {
  type LinkedAccount,
  type SocialProvider,
  useFocusAfterConfirm,
  useInstance,
  useLinkedAccounts,
  useLinkProvider,
  useUnlinkAccount,
} from '@/hooks';
import { oauthErrorMessage } from '../auth/oauth-error';

const ICONS = { google: IconBrandGoogle, github: IconBrandGithub } as const;
const isProvider = (id: string): id is SocialProvider => id in ICONS;

/** Linked Google and GitHub accounts: add one, or take one away (never the last way to sign in). */
export function SignInMethods(): ReactElement | null {
  const { t } = useTranslation();
  const instance = useInstance();
  const accounts = useLinkedAccounts();
  const link = useLinkProvider();
  const unlink = useUnlinkAccount();
  // A failed link returns here with `?error=<code>`; read once, on arrival.
  const card = useRef<HTMLDivElement>(null);
  // The unlinked row, and its button, are gone afterwards: focus goes to the card.
  const focus = useFocusAfterConfirm(() => card.current);
  const [returned] = useState(() => new URLSearchParams(window.location.search).get('error') ?? undefined);

  const enabled = (instance.data?.socialProviders ?? []).filter(isProvider);
  const linked = (accounts.data ?? []).filter((a: LinkedAccount) => isProvider(a.providerId));
  if (!enabled.length && !linked.length) return null;
  const free = enabled.filter((p: SocialProvider) => !linked.some((a: LinkedAccount) => a.providerId === p));
  const name = (p: string): string => t(`auth.social.${p}`);

  return (
    <div ref={card} tabIndex={-1} className="outline-none">
      <SettingsCard title={t('signInMethods.title')} description={t('signInMethods.intro')}>
        {accounts.isError ? (
          <LoadError message={t('signInMethods.loadError')} onRetry={(): void => void accounts.refetch()} />
        ) : linked.length ? (
          <ul className="flex flex-col">
            {linked.map((a: LinkedAccount) => (
              <li
                key={a.id}
                className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-border py-2 first:border-t-0"
              >
                <span className="font-medium">{name(a.providerId)}</span>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 px-4"
                      aria-label={t('signInMethods.unlinkLabel', { provider: name(a.providerId) })}
                    >
                      <IconUnlink aria-hidden />
                      {t('signInMethods.unlink')}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent onCloseAutoFocus={focus.onCloseAutoFocus}>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        {t('signInMethods.unlinkTitle', { provider: name(a.providerId) })}
                      </AlertDialogTitle>
                      <AlertDialogDescription>{t('signInMethods.unlinkBody')}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="h-11 px-4">{t('signInMethods.cancel')}</AlertDialogCancel>
                      <AlertDialogAction
                        className="h-11 px-4"
                        onClick={() => {
                          focus.confirm();
                          unlink.mutate(a.id);
                        }}
                      >
                        {t('signInMethods.unlink')}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-muted-foreground">{t('signInMethods.none')}</p>
        )}
        {unlink.isError ? (
          <FormError
            message={
              unlink.error.code === 'LAST_SIGN_IN_METHOD' ? unlink.error.message : t('signInMethods.unlinkError')
            }
          />
        ) : null}
        {returned ? <FormError message={oauthErrorMessage(returned, t)} /> : null}
        {free.length ? (
          <div className="flex flex-wrap gap-2">
            {free.map((p: SocialProvider) => {
              const Icon = ICONS[p];
              return (
                <Button
                  key={p}
                  type="button"
                  variant="outline"
                  className="h-11 px-4"
                  disabled={link.isPending}
                  onClick={() => link.mutate(p)}
                >
                  <Icon aria-hidden />
                  {t('signInMethods.link', { provider: name(p) })}
                </Button>
              );
            })}
          </div>
        ) : null}
        {link.isError ? <FormError message={t('signInMethods.linkError')} /> : null}
      </SettingsCard>
    </div>
  );
}
