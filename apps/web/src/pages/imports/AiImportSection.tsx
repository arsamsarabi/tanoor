import { IconSparkles } from '@tabler/icons-react';
import { useNavigate } from '@tanstack/react-router';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { FormError, TextField } from '@/components';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { type AiImportInput, useAiImport } from '@/hooks';

type Kind = AiImportInput['kind'];
/** The server's words for limits and bad input; everything else gets our own translated text. */
const SERVER_WORDS = [400, 429];

/** Import with AI: pasted text, a link or a photo become a draft to review. Rendered only when the instance has it on. */
export function AiImportSection(): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const make = useAiImport();
  const [kind, setKind] = useState<Kind>('text');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (make.isPending) return;
    const input: AiImportInput | null =
      kind === 'text'
        ? { kind, text: text.trim() }
        : kind === 'link'
          ? { kind, url: url.trim() }
          : file && { kind, file };
    if (!input || ('text' in input && !input.text) || ('url' in input && !input.url)) {
      e.currentTarget.querySelector<HTMLElement>('textarea, input')?.focus();
      return;
    }
    make.mutate(input, {
      onSuccess: (done: { recipeId: string }): void =>
        void navigate({ to: '/recipes/$recipeId', params: { recipeId: done.recipeId } }),
    });
  };

  const error = make.error;
  const message =
    error instanceof ApiError
      ? SERVER_WORDS.includes(error.status) && error.message
        ? error.message
        : t(`imports.ai.error.${[404, 413, 422].includes(error.status) ? error.status : 'other'}`)
      : t('imports.ai.error.other');

  return (
    <section aria-labelledby="ai-import" className="flex flex-col gap-4 rounded-xl border p-4">
      <h2 id="ai-import" className="font-heading text-section">
        {t('imports.ai.title')}
      </h2>
      <p className="text-small text-muted-foreground">{t('imports.ai.disclaimer')}</p>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <Tabs value={kind} onValueChange={(v: string): void => setKind(v as Kind)}>
          <TabsList>
            <TabsTrigger value="text">{t('imports.ai.text')}</TabsTrigger>
            <TabsTrigger value="link">{t('imports.ai.link')}</TabsTrigger>
            <TabsTrigger value="photo">{t('imports.ai.photo')}</TabsTrigger>
          </TabsList>
          <TabsContent value="text" className="flex flex-col gap-2 pt-3">
            <Label htmlFor="ai-text">{t('imports.ai.textLabel')}</Label>
            <Textarea
              id="ai-text"
              rows={6}
              maxLength={20000}
              value={text}
              aria-describedby="ai-text-hint"
              onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setText(e.currentTarget.value)}
            />
            <p id="ai-text-hint" className="text-small text-muted-foreground">
              {t('imports.ai.textHint')}
            </p>
          </TabsContent>
          <TabsContent value="link" className="pt-3">
            <TextField
              label={t('imports.ai.linkLabel')}
              hint={t('imports.ai.linkHint')}
              type="url"
              inputMode="url"
              autoComplete="off"
              className="h-11"
              value={url}
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setUrl(e.currentTarget.value)}
            />
          </TabsContent>
          <TabsContent value="photo" className="flex flex-col gap-2 pt-3">
            <Label htmlFor="ai-photo">{t('imports.ai.photoLabel')}</Label>
            <input
              id="ai-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              aria-describedby="ai-photo-hint"
              className="text-small"
              onChange={(e: ChangeEvent<HTMLInputElement>): void => setFile(e.currentTarget.files?.[0] ?? null)}
            />
            <p id="ai-photo-hint" className="text-small text-muted-foreground">
              {t('imports.ai.photoHint')}
            </p>
          </TabsContent>
        </Tabs>
        {make.isError ? <FormError message={message} /> : null}
        <Button type="submit" className="h-11 self-start px-6" aria-busy={make.isPending}>
          <IconSparkles aria-hidden />
          {make.isPending ? t('imports.ai.working') : t('imports.ai.start')}
        </Button>
      </form>
    </section>
  );
}
