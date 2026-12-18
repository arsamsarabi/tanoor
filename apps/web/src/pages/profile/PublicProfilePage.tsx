import { type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, GRID, LoadError, LoadMoreButton, Page, RecipeCard } from '@/components';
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
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { initials } from '@/components/user-avatar';
import {
  type ExploreRecipe,
  type PublicProfile,
  pagesItems,
  useBlock,
  useFollow,
  useInstance,
  useLoadMore,
  usePublicProfile,
  usePublicProfileRecipes,
} from '@/hooks';
import { photoUrl } from '@/services';

/** A visitor can't ask the media API about this photo, so the page just tries to show it and keeps the initials if it won't load. */
function Face({ profile }: { readonly profile: PublicProfile }): ReactElement {
  const [broken, setBroken] = useState(false);
  return (
    <Avatar className="size-24 text-2xl">
      {profile.image && !broken ? (
        <img
          src={photoUrl(profile.image, 'thumb')}
          alt=""
          className="size-full rounded-full object-cover"
          onError={(): void => setBroken(true)}
        />
      ) : (
        <AvatarFallback className="bg-secondary font-medium text-secondary-foreground">
          {initials(profile.name)}
        </AvatarFallback>
      )}
    </Avatar>
  );
}

/** Follow and block, for a signed-in cook looking at someone else's page while the instance has social on. */
function SocialControls({ profile }: { readonly profile: PublicProfile }): ReactElement | null {
  const { t } = useTranslation();
  const social = Boolean(useInstance().data?.social);
  const follow = useFollow(profile.handle);
  const block = useBlock();
  const viewer = profile.viewer;
  if (!social || !viewer || viewer.self) return null;
  if (viewer.blocked) return <p className="text-small text-muted-foreground">{t('publicProfile.blocked')}</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        className="h-11 px-6"
        variant={viewer.following ? 'outline' : 'default'}
        aria-pressed={viewer.following}
        disabled={follow.isPending}
        onClick={(): void => follow.mutate(!viewer.following)}
      >
        {t(viewer.following ? 'publicProfile.following' : 'publicProfile.follow')}
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="ghost" className="h-11 px-4">
            {t('publicProfile.block')}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('publicProfile.blockTitle', { name: profile.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('publicProfile.blockBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('publicProfile.blockCancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={(): void => block.mutate({ handle: profile.handle })}>
              {t('publicProfile.block')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {follow.isError || block.isError ? (
        <p role="alert" className="text-small text-destructive">
          {t('publicProfile.followFailed')}
        </p>
      ) : null}
    </div>
  );
}

/** What went wrong, in words: a missing page is the usual case. */
function Problem({
  status,
  onRetry,
}: {
  readonly status: number | undefined;
  readonly onRetry: () => void;
}): ReactElement {
  const { t } = useTranslation();
  if (status === 404) return <EmptyState message={t('publicProfile.notFound')} />;
  if (status === 401) return <EmptyState message={t('explore.signedOut')} />;
  return (
    <LoadError message={t(status === 429 ? 'explore.rateLimited' : 'publicProfile.loadError')} onRetry={onRetry} />
  );
}

/** A cook's public page: who they are and their Public recipes. Anyone the instance lets into Explore may open it. */
export function PublicProfilePage({ handle }: { readonly handle: string }): ReactElement {
  const { t } = useTranslation();
  const profile = usePublicProfile(handle);
  const recipes = usePublicProfileRecipes(handle, Boolean(profile.data));
  const list = useRef<HTMLUListElement>(null);
  const items = pagesItems<ExploreRecipe>(recipes.data);
  const loadMore = useLoadMore(list, items.length, recipes.fetchNextPage);

  if (!profile.data) {
    return (
      <Page title={t('publicProfile.title')} width="grid">
        {profile.isError ? (
          <Problem status={profile.error.status} onRetry={(): void => void profile.refetch()} />
        ) : null}
      </Page>
    );
  }
  return (
    <Page title={profile.data.name} width="grid">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <Face profile={profile.data} />
        <div className="flex flex-col gap-1">
          <p className="text-small text-muted-foreground">@{profile.data.handle}</p>
          {profile.data.bio ? <p className="max-w-prose whitespace-pre-line">{profile.data.bio}</p> : null}
          <SocialControls profile={profile.data} />
        </div>
      </div>
      <h2 className="font-heading text-section">{t('publicProfile.recipes')}</h2>
      {recipes.isError ? (
        <Problem status={recipes.error.status} onRetry={(): void => void recipes.refetch()} />
      ) : recipes.data ? (
        items.length ? (
          <>
            <ul ref={list} className={GRID}>
              {items.map((r: ExploreRecipe) => (
                <li key={r.id}>
                  <RecipeCard recipe={r} />
                </li>
              ))}
            </ul>
            {recipes.hasNextPage ? (
              <LoadMoreButton
                loading={recipes.isFetchingNextPage}
                failed={recipes.isFetchNextPageError}
                onClick={(): void => void loadMore()}
              />
            ) : null}
          </>
        ) : (
          <EmptyState message={t('publicProfile.empty', { name: profile.data.name })} />
        )
      ) : null}
      <p className="text-small text-muted-foreground">{t('recipes.labels.disclaimer')}</p>
    </Page>
  );
}
