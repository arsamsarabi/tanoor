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
  // One save at a time, so two requests can't land out of order; edits made meanwhile go in the next one.
  const inFlight = useRef<boolean>(false);

  const flush = useCallback((): void => {
    clearTimeout(timer.current);
    const value = latest.current;
    if (value === stored.current || inFlight.current) return;
    inFlight.current = true;
    setStatus('saving');
    mutate(value, {
      onSuccess: (): void => {
        stored.current = value;
        setStatus(latest.current === value ? 'saved' : 'saving');
      },
      onError: (): void => setStatus('error'),
      onSettled: (): void => {
        inFlight.current = false;
        if (latest.current !== stored.current && stored.current === value) flush();
      },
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

  // Leaving the page saves what is pending.
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);
  return { text, status, change, flush };
}
