import {
  IconArrowsMaximize,
  IconCalendarPlus,
  IconChefHat,
  IconCopyPlus,
  IconDots,
  IconFlag,
  IconFolders,
  IconHistory,
  IconLogin2,
  IconPencil,
  IconPin,
  IconShare,
  IconTrash,
} from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { type ReactElement, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError } from '@/components';
import { MealSheet } from '@/components/meal-sheet';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  type Meal,
  type Recipe,
  useAdaptRecipe,
  useDeleteRecipe,
  useInstance,
  useOnline,
  useRecipeOrganisation,
  useSession,
  useSetPinned,
  useSnapshot,
} from '@/hooks';
import { toastSuccess } from '@/lib';
import { formatDay, todayIso } from '@/services';
import { FavouriteToggle } from './OrganiseActions';
import { OrganiseSheet } from './OrganiseSheet';
import { ReportSheet } from './ReportSheet';
import { ShareSheet } from './ShareSheet';

type Panel = 'organise' | 'report' | 'delete' | 'plan';

/** Everything done now and then: keep offline, organise, history, report and delete. */
function MoreMenu({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const online = useOnline();
  const instance = useInstance();
  const org = useRecipeOrganisation(recipe.id);
  const remove = useDeleteRecipe(recipe.id);
  // Held here, not in the menu: the menu unmounts as soon as an item is chosen.
  const snapshot = useSnapshot(recipe.id);
  const setPinned = useSetPinned(recipe.id);
  // The menu opens these; they are controlled so they outlive the menu closing.
  const [panel, setPanel] = useState<Panel | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // Their opener (the menu item) is gone by then, so focus goes back to the menu button.
  const refocus = (e: Event): void => {
    e.preventDefault();
    trigger.current?.focus();
  };
  const close = (open: boolean): void => {
    if (!open) setPanel(null);
  };
  const pinned = snapshot.data?.pinned ?? false;
  // A Private recipe here is one a household shares with you: there is nothing public to report.
  const canReport = !recipe.isOwner && recipe.visibility !== 'private' && online && instance.data?.reportButton;
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            type="button"
            variant="outline"
            className="size-11"
            aria-label={t('recipes.view.more')}
            title={t('recipes.view.more')}
          >
            <IconDots aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem asChild>
            <Link
              to="/recipes/$recipeId/full"
              params={{ recipeId: recipe.id }}
              // Asked for here, on the click: a browser only fills the screen for a gesture.
              onClick={(): void => void document.documentElement.requestFullscreen?.().catch((): void => {})}
            >
              <IconArrowsMaximize aria-hidden />
              {t('kitchen.open')}
            </Link>
          </DropdownMenuItem>
          {/* Local only, so it works offline. It waits for the snapshot an online open makes, and says so. */}
          <DropdownMenuCheckboxItem
            checked={pinned}
            disabled={!snapshot.data || setPinned.isPending}
            onCheckedChange={(on: boolean): void =>
              setPinned.mutate(on, {
                onSuccess: (): void => toastSuccess(t(on ? 'offline.kept' : 'offline.unkept')),
              })
            }
          >
            <IconPin aria-hidden />
            <span className="flex flex-col">
              {t('offline.keep')}
              {snapshot.data ? null : <span className="text-small">{t('offline.keepWaiting')}</span>}
            </span>
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem disabled={!online} onSelect={(): void => setPanel('plan')}>
            <IconCalendarPlus aria-hidden />
            {t('recipes.view.plan')}
          </DropdownMenuItem>
          {org.data || !online ? (
            <DropdownMenuItem disabled={!online} onSelect={(): void => setPanel('organise')}>
              <IconFolders aria-hidden />
              {t('organisation.sheet.open')}
            </DropdownMenuItem>
          ) : null}
          {recipe.isOwner ? (
            <>
              <DropdownMenuItem asChild disabled={!online}>
                <Link to="/recipes/$recipeId/history" params={{ recipeId: recipe.id }}>
                  <IconHistory aria-hidden />
                  {t('recipes.view.history')}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" disabled={!online} onSelect={(): void => setPanel('delete')}>
                <IconTrash aria-hidden />
                {t('recipes.view.delete')}
              </DropdownMenuItem>
            </>
          ) : null}
          {canReport ? (
            <DropdownMenuItem onSelect={(): void => setPanel('report')}>
              <IconFlag aria-hidden />
              {t('report.open')}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {org.data ? (
        <OrganiseSheet
          recipeId={recipe.id}
          isOwner={recipe.isOwner}
          org={org.data}
          open={panel === 'organise'}
          onOpenChange={close}
          onCloseAutoFocus={refocus}
        />
      ) : null}
      <MealSheet
        draft={panel === 'plan' ? { date: todayIso(), recipe: { id: recipe.id, name: recipe.name } } : undefined}
        onDone={(saved?: Meal): void => {
          setPanel(null);
          if (saved) {
            const day = formatDay(saved.startDate, { weekday: 'long', day: 'numeric', month: 'long' });
            toastSuccess(t('planner.meal.added', { day }));
          }
        }}
        onCloseAutoFocus={refocus}
      />
      {canReport ? (
        <ReportSheet recipe={recipe} open={panel === 'report'} onOpenChange={close} onCloseAutoFocus={refocus} />
      ) : null}
      <AlertDialog open={panel === 'delete'} onOpenChange={close}>
        <AlertDialogContent onCloseAutoFocus={refocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('recipes.view.deleteTitle', { name: recipe.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('recipes.view.deleteBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-11 px-4">{t('recipes.view.keep')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-11 px-4"
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: (): void => {
                    toastSuccess(t('recipes.view.deleted', { name: recipe.name }));
                    void navigate({ to: '/recipes' });
                  },
                })
              }
            >
              <IconTrash aria-hidden />
              {t('recipes.view.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {remove.isError ? (
        <div className="order-last w-full">
          <FormError message={t('recipes.view.deleteError')} />
        </div>
      ) : null}
    </>
  );
}

/** The owner's second action. Just the pencil on phones, so the row stays on one line. */
function EditAction({
  recipeId,
  disabledBy,
}: {
  readonly recipeId: string;
  /** Set when offline: the id of the line that says why. */
  readonly disabledBy: string | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const label = (
    <>
      <IconPencil aria-hidden />
      <span className="max-sm:sr-only">{t('recipes.view.edit')}</span>
    </>
  );
  return disabledBy ? (
    <Button type="button" variant="outline" disabled aria-describedby={disabledBy} className="h-11 min-w-11 sm:px-4">
      {label}
    </Button>
  ) : (
    <Button asChild variant="outline" className="h-11 min-w-11 sm:px-4">
      <Link to="/recipes/$recipeId/edit" params={{ recipeId }}>
        {label}
      </Link>
    </Button>
  );
}

function AdaptAction({
  recipe,
  disabledBy,
}: {
  readonly recipe: Recipe;
  readonly disabledBy: string | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const adapt = useAdaptRecipe(recipe.id);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-11 px-4"
        aria-describedby={disabledBy}
        disabled={Boolean(disabledBy) || adapt.isPending}
        onClick={() =>
          adapt.mutate(undefined, {
            onSuccess: (copy: Recipe) => void navigate({ to: '/recipes/$recipeId', params: { recipeId: copy.id } }),
          })
        }
      >
        <IconCopyPlus aria-hidden />
        {adapt.isPending ? t('recipes.view.adapting') : t('recipes.view.adapt')}
      </Button>
      {adapt.isError ? (
        <div className="order-last w-full">
          <FormError message={t('recipes.view.adaptError')} />
        </div>
      ) : null}
    </>
  );
}

/**
 * One row in the title card. Cook is this page's one primary; beside it, the next most likely action (Edit for the
 * owner, Adapt for another cook, sign-in for a visitor). Favourite, Share and More sit at the far end.
 */
export function RecipeActions({ recipe }: { readonly recipe: Recipe }): ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  const online = useOnline();
  const why = online ? undefined : `offline-why-${recipe.id}`;
  // Offline the session can't be checked, so an owner's recipe still shows the owner's controls.
  const signedIn = Boolean(session.data) || !online;
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t pt-5 sm:gap-2">
      <Button asChild className="h-11 px-3.5 sm:px-5">
        <Link to="/recipes/$recipeId/cook" params={{ recipeId: recipe.id }} search={{}}>
          <IconChefHat aria-hidden />
          {t('recipes.view.cook')}
        </Link>
      </Button>
      {recipe.isOwner ? (
        <EditAction recipeId={recipe.id} disabledBy={why} />
      ) : signedIn ? (
        <AdaptAction recipe={recipe} disabledBy={why} />
      ) : session.isSuccess ? (
        <Button asChild variant="outline" className="h-11 px-4">
          <Link to="/sign-in">
            <IconLogin2 aria-hidden className="rtl:-scale-x-100" />
            {t('recipes.view.signInToAdapt')}
          </Link>
        </Button>
      ) : null}
      {signedIn ? (
        <div className="ms-auto flex flex-wrap justify-end gap-1.5 sm:gap-2">
          {online ? <FavouriteToggle recipeId={recipe.id} /> : null}
          {recipe.isOwner ? (
            online ? (
              <ShareSheet recipe={recipe} />
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled
                aria-describedby={why}
                aria-label={t('recipes.share.open')}
                className="size-11"
              >
                <IconShare aria-hidden />
              </Button>
            )
          ) : null}
          <MoreMenu recipe={recipe} />
        </div>
      ) : null}
      {why ? (
        <p id={why} className="order-last w-full text-small text-muted-foreground">
          {recipe.isOwner ? t('offline.editsNeedConnection') : t('offline.adaptNeedsConnection')}
        </p>
      ) : null}
    </div>
  );
}
