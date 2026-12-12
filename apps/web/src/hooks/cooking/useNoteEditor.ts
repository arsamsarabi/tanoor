import { useCallback, useEffect, useRef, useState } from 'react';
import { useSaveCookingNote } from './cooking-note';

export type NoteStatus = 'idle' | 'saving' | 'saved' | 'error';
const DEBOUNCE_MS = 800;

/** A note being typed: saves 800 ms after the last key, on blur and when closed, and says how it went. Last write wins. */
export function useNoteEditor(
  recipeId: string,
  saved: string,
): {
  text: string;
  status: NoteStatus;
  change: (text: string) => void;
  flush: () => void;
} {
  const { mutate } = useSaveCookingNote(recipeId);
  const [text, setText] = useState<string>(saved);
  const [status, setStatus] = useState<NoteStatus>('idle');
  const latest = useRef<string>(saved);
  const stored = useRef<string>(saved);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback((): void => {
    clearTimeout(timer.current);
    const value = latest.current;
    if (value === stored.current) return;
    setStatus('saving');
    mutate(value, {
      onSuccess: (): void => {
        stored.current = value;
        setStatus(latest.current === value ? 'saved' : 'saving');
      },
      onError: (): void => setStatus('error'),
    });
  }, [mutate]);

  const change = useCallback(
    (next: string): void => {
      latest.current = next;
      setText(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, DEBOUNCE_MS);
    },
    [flush],
  );

  // Closing the note, or leaving the page, saves what is pending.
  useEffect(() => flush, [flush]);
  return { text, status, change, flush };
}
