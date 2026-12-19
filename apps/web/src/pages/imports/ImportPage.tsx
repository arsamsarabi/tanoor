import { IconDownload, IconPencil, IconRefresh } from '@tabler/icons-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { type ChangeEvent, type FormEvent, type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError, LoadError, Page, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { importRunning, type RecipeImport, useCreateImport, useImports, useInstance } from '@/hooks';
import { AiImportSection } from './AiImportSection';

const linkClass = 'rounded-sm text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring';

/** One import: where it came from, how it is going, and what to do next. */
function ImportRow({
  item,
  onRetry,
}: {
  readonly item: RecipeImport;
  readonly onRetry: (url: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <li className="flex flex-col gap-2 border-t py-4 first:border-t-0 first:pt-0">
      <p className="text-small break-all text-muted-foreground">{item.url}</p>
      {importRunning(item) ? <p>{t('imports.running')}</p> : null}
      {item.state === 'ready' ? (
        item.recipeId ? (
          <Link to="/recipes/$recipeId" params={{ recipeId: item.recipeId }} className={`self-start ${linkClass}`}>
            {item.recipeName}
          </Link>
        ) : (
          <p>{t('imports.deleted')}</p>
        )
      ) : null}
      {item.failure ? (
        <>
          <p>{t(`imports.failure.${item.failure}`)}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="h-11 px-4" onClick={(): void => onRetry(item.url)}>
              <IconRefresh aria-hidden />
              {t('imports.retry')}
            </Button>
            <Button asChild variant="outline" className="h-11 px-4">
              <Link to="/recipes/new" search={{ source: item.url }}>
                <IconPencil aria-hidden />
                {t('imports.byHand')}
              </Link>
            </Button>
          </div>
        </>
      ) : null}
    </li>
  );
}

/** Paste a link; the worker makes a draft, which opens as soon as it is ready. */
export function ImportPage(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const imports = useImports();
  const create = useCreateImport();
  const aiOn = useInstance().data?.aiImport === true;
  const [url, setUrl] = useState('');
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const waiting = imports.data?.find((i) => i.id === waitingFor);
  const readyId = waiting?.state === 'ready' ? waiting.recipeId : null;
  useEffect(() => {
    if (readyId) void navigate({ to: '/recipes/$recipeId', params: { recipeId: readyId } });
  }, [readyId, navigate]);

  const start = (address: string): void =>
    create.mutate(address, {
      onSuccess: (i: RecipeImport): void => {
        setWaitingFor(i.id);
        setUrl('');
      },
    });
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    // The button is never disabled: a disabled button drops keyboard focus to the page.
    if (!url.trim()) e.currentTarget.querySelector('input')?.focus();
    else if (!create.isPending) start(url.trim());
  };
  // A 400 or 429 says what to do in the server's own words.
  const error = create.error;
  const message =
    error instanceof ApiError && (error.status === 400 || error.status === 429) ? error.message : t('imports.error');

  return (
    <Page title={t('imports.title')}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label={t('imports.url')}
          hint={t('imports.hint')}
          type="url"
          inputMode="url"
          autoComplete="off"
          className="h-11"
          value={url}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => setUrl(e.currentTarget.value)}
        />
        {create.isError ? <FormError message={message} /> : null}
        <Button type="submit" className="h-11 self-start px-6">
          <IconDownload aria-hidden />
          {t('imports.start')}
        </Button>
      </form>
      {aiOn ? <AiImportSection /> : null}
      {/* Says how the import you just started is going; the list below holds the actions. */}
      <p role="status" className="text-small">
        {waiting
          ? waiting.failure
            ? t(`imports.failure.${waiting.failure}`)
            : importRunning(waiting)
              ? t('imports.running')
              : t('imports.ready')
          : ''}
      </p>
      <section aria-labelledby="recent" className="flex flex-col gap-4">
        <h2 id="recent" className="font-heading text-section">
          {t('imports.recent')}
        </h2>
        {imports.data ? (
          imports.data.length ? (
            <ul>
              {imports.data.map((i: RecipeImport) => (
                <ImportRow key={i.id} item={i} onRetry={start} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{t('imports.none')}</p>
          )
        ) : imports.isError ? (
          <LoadError message={t('imports.loadError')} onRetry={() => void imports.refetch()} />
        ) : (
          <p className="text-muted-foreground">{t('imports.loading')}</p>
        )}
      </section>
    </Page>
  );
}
