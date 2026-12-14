import { IconCheck, IconCopy } from '@tabler/icons-react';
import { type FocusEvent, type ReactElement, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormError } from './form-error';

/**
 * A read-only link with Copy (Button Copy's pattern): the label reads Copied for 2 s while the name stays
 * Copy link, and the status line announces it. If the clipboard refuses, it says so and selects the link.
 */
export function CopyLinkField({
  url,
  label,
  action,
}: {
  readonly url: string;
  readonly label: string;
  /** The button's words, when what is copied is not a link. */
  readonly action?: string;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copied = status === 'copied';
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout((): void => setStatus('idle'), 2000);
    return (): void => clearTimeout(timer);
  }, [copied]);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      setStatus('failed');
      input.current?.select();
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          ref={input}
          id={id}
          readOnly
          value={url}
          onFocus={(e: FocusEvent<HTMLInputElement>): void => e.currentTarget.select()}
          // Wraps the button under it rather than cut the text off on a phone.
          className="min-w-0 grow basis-64"
        />
        {/* Fixed width, so the swap to Copied doesn't shift the field. */}
        <Button
          type="button"
          variant="outline"
          aria-label={action ?? t('copyLink.copy')}
          className="h-11 min-w-32 px-4"
          onClick={() => void copy()}
        >
          {copied ? <IconCheck aria-hidden /> : <IconCopy aria-hidden />}
          {copied ? t('copyLink.copiedLabel') : (action ?? t('copyLink.copy'))}
        </Button>
      </div>
      <p role="status" className="text-small text-muted-foreground">
        {copied ? (action ? t('copyLink.copiedLabel') : t('copyLink.copied')) : null}
      </p>
      {status === 'failed' ? <FormError message={t('copyLink.copyError')} /> : null}
    </div>
  );
}
