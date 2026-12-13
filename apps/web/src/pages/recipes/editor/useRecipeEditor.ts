import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { RecipeInput } from '@/hooks';
import { draftToDocument, EDITOR_TABS, type EditorTab, type FieldError, type RecipeDraft, tabOf } from '@/services';

export type EditorView = EditorTab | 'preview';

export interface RecipeEditor {
  readonly draft: RecipeDraft;
  readonly update: (patch: Partial<RecipeDraft>) => void;
  /** The error key for a field path, from the last failed submit. */
  readonly errorFor: (field: string) => string | undefined;
  readonly tab: EditorView;
  readonly setTab: (tab: EditorView) => void;
  readonly formRef: RefObject<HTMLFormElement | null>;
  /** The document to send, or null after showing the errors, opening the tab with the first one and focusing it. */
  readonly submit: () => RecipeInput | null;
}

/** The editor's draft, its errors and the open tab. A new `initial` needs a remount (key the form). */
export function useRecipeEditor(
  initial: RecipeDraft,
  initialTab: EditorView = 'basics',
  coverRequired = false,
): RecipeEditor {
  const [draft, setDraft] = useState<RecipeDraft>(initial);
  const [errors, setErrors] = useState<readonly FieldError[]>([]);
  const [tab, setTab] = useState<EditorView>(initialTab);
  const formRef = useRef<HTMLFormElement>(null);
  const update = (patch: Partial<RecipeDraft>): void => setDraft((d: RecipeDraft): RecipeDraft => ({ ...d, ...patch }));
  const errorFor = (field: string): string | undefined => errors.find((e: FieldError) => e.field === field)?.key;
  const submit = (): RecipeInput | null => {
    const result = draftToDocument(draft, coverRequired);
    // Rendered now, with the first error's tab open, so its first invalid field can take focus.
    flushSync((): void => {
      setErrors(result.ok ? [] : result.errors);
      const first = result.ok
        ? undefined
        : EDITOR_TABS.find((t: EditorTab) => result.errors.some((e: FieldError) => tabOf(e.field) === t));
      if (first) setTab(first);
    });
    if (result.ok) return result.document;
    formRef.current
      ?.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden]) :is([aria-invalid="true"], [data-invalid])')
      ?.focus();
    return null;
  };
  return { draft, update, errorFor, tab, setTab, formRef, submit };
}
