import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { RecipeInput } from '@/hooks';
import { draftToDocument, type FieldError, type RecipeDraft } from '@/services';

export interface RecipeEditor {
  readonly draft: RecipeDraft;
  readonly update: (patch: Partial<RecipeDraft>) => void;
  /** The error key for a field path, from the last failed submit. */
  readonly errorFor: (field: string) => string | undefined;
  readonly formRef: RefObject<HTMLFormElement | null>;
  /** The document to send, or null after showing the errors and focusing the first one. */
  readonly submit: () => RecipeInput | null;
}

/** The editor's draft and its errors. A new `initial` needs a remount (key the form). */
export function useRecipeEditor(initial: RecipeDraft): RecipeEditor {
  const [draft, setDraft] = useState<RecipeDraft>(initial);
  const [errors, setErrors] = useState<readonly FieldError[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const update = (patch: Partial<RecipeDraft>): void => setDraft((d: RecipeDraft): RecipeDraft => ({ ...d, ...patch }));
  const errorFor = (field: string): string | undefined => errors.find((e: FieldError) => e.field === field)?.key;
  const submit = (): RecipeInput | null => {
    const result = draftToDocument(draft);
    // Rendered now, so the first invalid field in form order can take focus.
    flushSync((): void => setErrors(result.ok ? [] : result.errors));
    if (result.ok) return result.document;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')?.focus();
    return null;
  };
  return { draft, update, errorFor, formRef, submit };
}
