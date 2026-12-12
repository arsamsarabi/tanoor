import {
  createContext,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useNow } from '@/hooks';
import { unlockAudio } from '@/lib';
import {
  type CookingSession,
  formatSpan,
  MAX_TIMERS,
  parseSession,
  type SessionAction,
  sessionReducer,
} from '@/services';

interface Said {
  readonly text: string;
  readonly n: number;
}
// A repeated sentence ends in a non-breaking space on alternate calls, so the live region sees a change and reads it again.
const said = (prev: Said, text: string): Said => ({ text, n: prev.n + 1 });
const shown = (s: Said): string => (s.n % 2 ? `${s.text}\u00A0` : s.text);

interface SessionModel {
  readonly session: CookingSession;
  readonly dispatch: (action: SessionAction) => void;
  /** Epoch ms, refreshed each second while a timer runs and whenever the tab returns. */
  readonly now: number;
  /** Says something to screen readers: politely, or urgently (it interrupts). */
  readonly announce: (text: string, urgent?: boolean) => void;
  readonly startTimer: (label: string, seconds: number) => void;
}

const Context = createContext<SessionModel | null>(null);

const storageKey = (recipeId: string): string => `tanoor.cook.${recipeId}`;
const load = (recipeId: string): CookingSession => {
  try {
    return parseSession(sessionStorage.getItem(storageKey(recipeId)));
  } catch {
    return parseSession(null);
  }
};

/**
 * One cooking sitting for one recipe: ticked ingredients, scale and timers. It lives in `sessionStorage`, so it
 * survives a reload and ends with the tab. Also owns the two screen-reader live regions the page speaks through.
 */
export function CookingSessionProvider({
  recipeId,
  children,
}: {
  readonly recipeId: string;
  readonly children: ReactNode;
}): ReactElement {
  const { t } = useTranslation();
  const [session, dispatch] = useReducer(sessionReducer, recipeId, load);
  const [spoken, setSpoken] = useState<{ polite: Said; urgent: Said }>({
    polite: { text: '', n: 0 },
    urgent: { text: '', n: 0 },
  });
  // Ticks only while a timer is still counting down; one that has rung needs no clock.
  const now = useNow(session.timers.some((x) => x.endsAt !== null && x.endsAt > Date.now()));

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey(recipeId), JSON.stringify(session));
    } catch {
      // Storage full or blocked: the session simply won't survive a reload.
    }
  }, [recipeId, session]);

  const announce = useCallback((text: string, urgent = false): void => {
    setSpoken((s) => (urgent ? { ...s, urgent: said(s.urgent, text) } : { ...s, polite: said(s.polite, text) }));
  }, []);

  const startTimer = useCallback(
    (label: string, seconds: number): void => {
      if (session.timers.length >= MAX_TIMERS) {
        announce(t('cooking.timers.full'));
        return;
      }
      unlockAudio();
      dispatch({ type: 'addTimer', id: crypto.randomUUID(), label, durationMs: seconds * 1000, now: Date.now() });
      announce(t('cooking.timers.started', { label, time: formatSpan(seconds, t) }));
    },
    [session.timers.length, announce, t],
  );

  const model = useMemo<SessionModel>(
    () => ({ session, dispatch, now, announce, startTimer }),
    [session, now, announce, startTimer],
  );
  return (
    <Context value={model}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {shown(spoken.polite)}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">
        {shown(spoken.urgent)}
      </div>
    </Context>
  );
}

export function useCookingSession(): SessionModel {
  const model = useContext(Context);
  if (!model) throw new Error('useCookingSession needs a CookingSessionProvider');
  return model;
}
