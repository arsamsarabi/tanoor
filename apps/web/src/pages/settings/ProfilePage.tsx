import { type ChangeEvent, type FormEvent, type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError, Page, SectionTabs, TextField } from '@/components';
import { AvatarField } from '@/components/avatar-field';
import { SettingsCard } from '@/components/settings-card';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { UserAvatar } from '@/components/user-avatar';
import { type Profile, useChangePassword, useProfile, useSaveProfile, useSession } from '@/hooks';

const BIO_MAX = 500;
const PASSWORD_MIN = 10;

function ProfilePhoto({ profile }: { readonly profile: Profile }): ReactElement {
  const save = useSaveProfile();
  return (
    <AvatarField
      image={profile.image}
      avatar={() => <UserAvatar name={profile.name} image={profile.image} className="size-24 text-2xl" />}
      saving={save.isPending}
      saveError={save.error?.message}
      onChange={(image: string | null): void => save.mutate({ image })}
    />
  );
}

function DetailsForm({ saved }: { readonly saved: Profile }): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const session = useSession();
  const save = useSaveProfile();
  const [name, setName] = useState(saved.name);
  const [bio, setBio] = useState(saved.bio);
  const [missingName, setMissingName] = useState(false);
  const changed = name.trim() !== saved.name || bio.trim() !== saved.bio;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    setMissingName(!name.trim());
    if (name.trim()) save.mutate({ name, bio });
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        label={t('profile.name')}
        autoComplete="name"
        maxLength={100}
        value={name}
        error={missingName ? t('profile.nameRequired') : undefined}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setName(e.currentTarget.value)}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>{t('profile.bio')}</Label>
        <Textarea
          id={id}
          rows={3}
          maxLength={BIO_MAX}
          aria-describedby={`${id}-hint`}
          value={bio}
          onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setBio(e.currentTarget.value)}
        />
        <p id={`${id}-hint`} className="flex justify-between gap-4 text-small text-muted-foreground">
          <span>{t('profile.bioHint')}</span>
          <span className="tabular-nums">
            {bio.length}/{BIO_MAX}
          </span>
        </p>
      </div>
      {session.data ? (
        <p className="text-small text-muted-foreground">
          {t('profile.signsInAs')} <span className="break-all text-foreground">{session.data.user.email}</span>
        </p>
      ) : null}
      {save.isError ? <FormError message={save.error.message} /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-6" disabled={!changed || save.isPending}>
          {save.isPending ? t('profile.saving') : t('profile.save')}
        </Button>
        <p role="status" className="text-small text-muted-foreground">
          {save.isSuccess && !changed ? t('profile.saved') : ''}
        </p>
      </div>
    </form>
  );
}

function PasswordForm(): ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [short, setShort] = useState(false);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    setShort(next.length < PASSWORD_MIN);
    if (next.length < PASSWORD_MIN) return;
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: (): void => {
          setCurrent('');
          setNext('');
        },
      },
    );
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {/* Password managers file the new password under this name. */}
      <input type="email" autoComplete="username" value={session.data?.user.email ?? ''} readOnly hidden />
      <TextField
        label={t('profile.password.current')}
        type="password"
        autoComplete="current-password"
        value={current}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setCurrent(e.currentTarget.value)}
      />
      <TextField
        label={t('profile.password.new')}
        type="password"
        autoComplete="new-password"
        hint={t('profile.password.hint', { min: PASSWORD_MIN })}
        error={short ? t('profile.password.short', { min: PASSWORD_MIN }) : undefined}
        value={next}
        onChange={(e: ChangeEvent<HTMLInputElement>): void => setNext(e.currentTarget.value)}
      />
      {change.isError ? (
        <FormError
          message={
            change.error.code === 'INVALID_PASSWORD'
              ? t('profile.password.wrong')
              : (change.error.message ?? t('profile.password.failed'))
          }
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" className="h-11 px-4" disabled={!current || !next || change.isPending}>
          {t('profile.password.change')}
        </Button>
        <p role="status" className="text-small text-muted-foreground">
          {change.isSuccess ? t('profile.password.changed') : ''}
        </p>
      </div>
    </form>
  );
}

/** Who you are on this Tanoor, and your password. */
export function ProfilePage(): ReactElement {
  const { t } = useTranslation();
  const profile = useProfile();
  return (
    <Page title={t('preferences.title')} tabs={<SectionTabs section="preferences" />}>
      {profile.data ? (
        <>
          <SettingsCard title={t('profile.title')} description={t('profile.intro')}>
            <ProfilePhoto profile={profile.data} />
            <DetailsForm saved={profile.data} />
          </SettingsCard>
          <SettingsCard title={t('profile.password.title')} description={t('profile.password.intro')}>
            <PasswordForm />
          </SettingsCard>
        </>
      ) : profile.isError ? (
        <LoadError message={t('profile.loadError')} onRetry={() => void profile.refetch()} />
      ) : (
        <ContentSkeleton>
          <SkeletonBlock className="h-96 rounded-xl" />
          <SkeletonBlock className="h-56 rounded-xl" />
        </ContentSkeleton>
      )}
    </Page>
  );
}
