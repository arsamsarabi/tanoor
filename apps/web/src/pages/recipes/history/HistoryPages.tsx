import { Link } from '@tanstack/react-router';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError, LoadError } from '@/components';
import { type RecipeVersionSummary, useRecipeVersion, useRecipeVersions } from '@/hooks';
import { RecipeContent } from '@/pages/recipes/recipe';

const when = (iso: string, language: string): string =>
  new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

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

/** Loading; a 404 (not yours, or gone) or 400 (no such version number) without retry; else Try again. */
function Status({ query }: { readonly query: { error: Error | null; refetch: () => unknown } }): ReactElement {
  const { t } = useTranslation();
  if (query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 400))
    return <FormError message={t('recipes.notFound')} />;
  if (query.error) return <LoadError message={t('recipes.history.loadError')} onRetry={() => void query.refetch()} />;
  return <p role="status">{t('auth.loading')}</p>;
}

/** Who saved a version, when, and what changed. */
function Changes({ version }: { readonly version: RecipeVersionSummary }): ReactElement {
  const { t, i18n } = useTranslation();
  return (
    <>
      <p className="text-sm">
        {t('recipes.history.by', { name: version.editor.name })} ·{' '}
        <time dateTime={version.dateCreated}>{when(version.dateCreated, i18n.language)}</time>
      </p>
      <p className="text-sm text-muted-foreground">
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
            <Changes version={snapshot.data} />
            <Link to="/recipes/$recipeId/history" params={{ recipeId }} className={`self-start text-sm ${linkClass}`}>
              {t('recipes.history.all')}
            </Link>
          </div>
          <article className="flex flex-col gap-6">
            {/* Not a heading: the content's own h2s (Ingredients, Method) sit at this level. */}
            <p className="font-heading text-3xl font-semibold tracking-tight">{snapshot.data.document.name}</p>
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
