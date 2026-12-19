import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { RecipeInput } from '@/hooks';
import { draftToDocument, EDITOR_TABS, type EditorTab, type FieldError, type RecipeDraft, tabOf } from '@/services';

/** A patch, or a function of the latest draft: an async callback (a finished photo upload) must not patch from the draft of the render that started it. */
export type DraftPatch = Partial<RecipeDraft> | ((latest: RecipeDraft) => Partial<RecipeDraft>);

export type EditorView = EditorTab | 'preview';

export interface RecipeEditor {
  readonly draft: RecipeDraft;
  readonly update: (patch: DraftPatch) => void;
  /** The error key for a field path, from the last failed submit. */
  readonly errorFor: (field: string) => string | undefined;
  readonly tab: EditorView;
  readonly setTab: (tab: EditorView) => void;
  readonly formRef: RefObject<HTMLFormElement | null>;
  /** The document to send, or null after showing the errors, opening the tab with the first one and focusing it. */
  readonly submit: () => RecipeInput | null;
}

/** The editor's draft, its errors and the open tab. A new `initial` needs a remount (key the form). */
export function useRecipeEditor(initial: RecipeDraft): RecipeEditor {
  const [draft, setDraft] = useState<RecipeDraft>(initial);
  const [errors, setErrors] = useState<readonly FieldError[]>([]);
  const [tab, setTab] = useState<EditorView>('basics');
  const formRef = useRef<HTMLFormElement>(null);
  const update = (patch: DraftPatch): void =>
    setDraft((d: RecipeDraft): RecipeDraft => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  const errorFor = (field: string): string | undefined => errors.find((e: FieldError) => e.field === field)?.key;
  const submit = (): RecipeInput | null => {
    const result = draftToDocument(draft);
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
