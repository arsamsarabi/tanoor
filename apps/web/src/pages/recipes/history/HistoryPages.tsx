import { IconArrowLeft } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError, LoadError, Page } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { type RecipeVersionSummary, useRecipeVersion, useRecipeVersions } from '@/hooks';
import { RecipeContent, RecipeSkeleton } from '@/pages/recipes/recipe';
import { RestoreVersion } from './RestoreVersion';

// British dates, as in the admin's invite list: day before month.
const when = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

const linkClass = 'rounded-sm text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring';

function HistoryShell({
  recipeId,
  title,
  wide = false,
  children,
}: {
  readonly recipeId: string;
  readonly title: string;
  /** As wide as the recipe page, for a snapshot's two-column body. */
  readonly wide?: boolean;
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <Page
      title={title}
      width={wide ? 'recipe' : 'reading'}
      before={
        <Button asChild variant="ghost" className="-ms-3 h-11 self-start px-3">
          <Link to="/recipes/$recipeId" params={{ recipeId }}>
            <IconArrowLeft aria-hidden className="rtl:-scale-x-100" />
            {t('recipes.history.back')}
          </Link>
        </Button>
      }
    >
      {children}
    </Page>
  );
}

/** Rows shaped like the version list: the version, who and when, what changed. */
function HistorySkeleton(): ReactElement {
  return (
    <ContentSkeleton>
      {['h-4 w-1/2', 'h-4 w-2/5', 'h-4 w-3/5'].map((changes: string) => (
        <div key={changes} className="flex flex-col gap-2">
          <SkeletonBlock className="h-5 w-24" />
          <SkeletonBlock className="h-4 w-1/3" />
          <SkeletonBlock className={changes} />
        </div>
      ))}
    </ContentSkeleton>
  );
}

/** Loading (`skeleton`); a 404 (not yours, or gone) or 400 (no such version number) without retry; else Try again. */
function Status({
  query,
  skeleton,
}: {
  readonly query: { error: Error | null; refetch: () => unknown };
  readonly skeleton: ReactElement;
}): ReactElement {
  const { t } = useTranslation();
  if (query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 400))
    return <FormError message={t('recipes.notFound')} />;
  if (query.error) return <LoadError message={t('recipes.history.loadError')} onRetry={() => void query.refetch()} />;
  return skeleton;
}

/** Who saved a version, when, and what changed. */
function Changes({ version }: { readonly version: RecipeVersionSummary }): ReactElement {
  const { t } = useTranslation();
  return (
    <>
      <p className="text-small">
        {t('recipes.history.by', { name: version.editor.name })} ·{' '}
        <time dateTime={version.dateCreated}>{when(version.dateCreated)}</time>
      </p>
      <p className="text-small text-muted-foreground">
        {version.changedFields.length
          ? t('recipes.history.changed', {
              list: version.changedFields.map((f) => t(`recipes.fields.${f}`)).join(', '),
            })
          : t('recipes.history.created')}
      </p>
    </>
  );
}

/** Owner only: every version, newest first, each linking to its snapshot. */
export function HistoryPage({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const versions = useRecipeVersions(recipeId);
  return (
    <HistoryShell recipeId={recipeId} title={t('recipes.history.title')}>
      {versions.data ? (
        <ol className="flex flex-col">
          {versions.data.map((v: RecipeVersionSummary) => (
            <li key={v.version} className="flex flex-col gap-1 border-t border-border py-4 first:border-t-0 first:pt-0">
              <Link
                to="/recipes/$recipeId/history/$version"
                params={{ recipeId, version: String(v.version) }}
                className={`self-start text-group ${linkClass}`}
              >
                {t('recipes.history.version', { n: v.version })}
              </Link>
              <Changes version={v} />
            </li>
          ))}
        </ol>
      ) : (
        <Status query={versions} skeleton={<HistorySkeleton />} />
      )}
    </HistoryShell>
  );
}

/** One version's read-only snapshot: the recipe view, with Restore above it when it is an older version. */
export function VersionPage({
  recipeId,
  version,
}: {
  readonly recipeId: string;
  readonly version: number;
}): ReactElement {
  const { t } = useTranslation();
  const snapshot = useRecipeVersion(recipeId, version);
  return (
    <HistoryShell recipeId={recipeId} title={t('recipes.history.version', { n: version })} wide>
      {snapshot.data ? (
        <>
          <div className="flex flex-col gap-1">
            <Changes version={snapshot.data} />
            <Link
              to="/recipes/$recipeId/history"
              params={{ recipeId }}
              className={`self-start text-small ${linkClass}`}
            >
              {t('recipes.history.all')}
            </Link>
          </div>
          <RestoreVersion recipeId={recipeId} version={version} document={snapshot.data.document} />
          <article>
            {/* The page's h1 is the version, so the recipe title is not a heading here. */}
            <RecipeContent recipe={snapshot.data.document} titleAs="p" />
          </article>
        </>
      ) : (
        <Status query={snapshot} skeleton={<RecipeSkeleton actions={false} />} />
      )}
    </HistoryShell>
  );
}
