import { Link } from '@tanstack/react-router';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError } from '@/components';
import { Button } from '@/components/ui/button';
import { type RecipeVersionSummary, useRecipeVersion, useRecipeVersions } from '@/hooks';
import { RecipeContent } from '@/pages/recipes/recipe';

const when = (iso: string): string =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

const linkClass = 'rounded-sm text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring';

function Page({
  recipeId,
  title,
  children,
}: {
  readonly recipeId: string;
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-12 pt-8">
      <Link to="/recipes/$recipeId" params={{ recipeId }} className={`self-start text-sm ${linkClass}`}>
        {t('recipes.history.back')}
      </Link>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </main>
  );
}

/** Loading, a 404 (not yours, or gone) without retry, or another failure with Try again. */
function Status({ query }: { readonly query: { error: Error | null; refetch: () => unknown } }): ReactElement {
  const { t } = useTranslation();
  if (query.error instanceof ApiError && query.error.status === 404)
    return <FormError message={t('recipes.notFound')} />;
  if (query.error)
    return (
      <div className="flex flex-col gap-4">
        <FormError message={t('recipes.history.loadError')} />
        <div>
          <Button className="h-11 px-6" onClick={() => void query.refetch()}>
            {t('auth.errors.retry')}
          </Button>
        </div>
      </div>
    );
  return <p role="status">{t('auth.loading')}</p>;
}

function Changes({ version }: { readonly version: RecipeVersionSummary }): ReactElement {
  const { t } = useTranslation();
  return (
    <p className="text-sm text-muted-foreground">
      {version.changedFields.length
        ? t('recipes.history.changed', { list: version.changedFields.map((f) => t(`recipes.fields.${f}`)).join(', ') })
        : t('recipes.history.created')}
    </p>
  );
}

/** Owner only: every version, newest first, each linking to its snapshot. */
export function HistoryPage({ recipeId }: { readonly recipeId: string }): ReactElement {
  const { t } = useTranslation();
  const versions = useRecipeVersions(recipeId);
  return (
    <Page recipeId={recipeId} title={t('recipes.history.title')}>
      {versions.data ? (
        <ol className="flex flex-col">
          {versions.data.map((v: RecipeVersionSummary) => (
            <li key={v.version} className="flex flex-col gap-1 border-t border-border py-3 first:border-t-0">
              <Link
                to="/recipes/$recipeId/history/$version"
                params={{ recipeId, version: String(v.version) }}
                className={`self-start font-medium ${linkClass}`}
              >
                {t('recipes.history.version', { n: v.version })}
              </Link>
              <p className="text-sm">
                {t('recipes.history.by', { name: v.editor.name })} ·{' '}
                <time dateTime={v.dateCreated}>{when(v.dateCreated)}</time>
              </p>
              <Changes version={v} />
            </li>
          ))}
        </ol>
      ) : (
        <Status query={versions} />
      )}
    </Page>
  );
}

/** One version's read-only snapshot: the recipe view without any controls. */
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
    <Page recipeId={recipeId} title={t('recipes.history.version', { n: version })}>
      {snapshot.data ? (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-sm">
              {t('recipes.history.by', { name: snapshot.data.editor.name })} ·{' '}
              <time dateTime={snapshot.data.dateCreated}>{when(snapshot.data.dateCreated)}</time>
            </p>
            <Changes version={snapshot.data} />
            <Link to="/recipes/$recipeId/history" params={{ recipeId }} className={`self-start text-sm ${linkClass}`}>
              {t('recipes.history.all')}
            </Link>
          </div>
          <article className="flex flex-col gap-6">
            <h2 className="font-heading text-3xl font-semibold tracking-tight">{snapshot.data.document.name}</h2>
            {snapshot.data.document.description ? (
              <p className="whitespace-pre-line">{snapshot.data.document.description}</p>
            ) : null}
            <RecipeContent recipe={snapshot.data.document} />
          </article>
        </>
      ) : (
        <Status query={snapshot} />
      )}
    </Page>
  );
}
