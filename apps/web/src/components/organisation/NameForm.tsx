import { IconPlus } from '@tabler/icons-react';
import { type ChangeEvent, type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import type { LabelKind } from '@/hooks';

/**
 * One name field and its button, for creating or renaming a category, tag or collection. A name already in use
 * (409) is a field error; any other failure says so in words. The form clears itself after a successful create.
 */
export function NameForm({
  kind,
  label,
  submitLabel,
  initial = '',
  onSubmit,
  onCancel,
  cancelLabel,
  disabled = false,
}: {
  /** Which filing list, for its duplicate-name error; omit where names may repeat. */
  readonly kind?: LabelKind;
  readonly label: string;
  readonly submitLabel: string;
  readonly initial?: string;
  readonly onSubmit: (name: string) => Promise<unknown>;
  readonly onCancel?: () => void;
  readonly cancelLabel?: string;
  readonly disabled?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    e.stopPropagation();
    const trimmed = name.trim();
    if (!trimmed) return setError(t('organisation.nameRequired'));
    setPending(true);
    setError(undefined);
    try {
      await onSubmit(trimmed);
      setName(initial);
    } catch (err) {
      setError(
        t(
          kind && err instanceof ApiError && err.status === 409
            ? `organisation.${kind}.duplicate`
            : 'organisation.saveError',
        ),
      );
    } finally {
      setPending(false);
    }
  };
  return (
    <form onSubmit={(e: FormEvent): void => void submit(e)} className="flex flex-wrap items-end gap-2" noValidate>
      <div className="min-w-48 flex-1">
        <TextField
          label={label}
          value={name}
          maxLength={80}
          error={error}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => {
            setName(e.target.value);
            setError(undefined);
          }}
        />
      </div>
      <Button type="submit" variant="outline" className="h-11 px-4" disabled={disabled || pending}>
        {initial ? null : <IconPlus aria-hidden />}
        {submitLabel}
      </Button>
      {onCancel ? (
        <Button type="button" variant="ghost" className="h-11 px-4" onClick={onCancel}>
          {cancelLabel}
        </Button>
      ) : null}
    </form>
  );
}
