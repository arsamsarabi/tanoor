import { type ReactElement, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { beep } from '@/lib';
import { timerStatus } from '@/services';
import { useCookingSession } from './CookingSession';

/** Rings once per finished timer: an urgent announcement, a vibration and a beep. Renders nothing. */
export function TimerAlerts(): ReactElement | null {
  const { t } = useTranslation();
  const { session, now, announce } = useCookingSession();
  const rung = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const timer of session.timers) {
      if (timerStatus(timer, now) !== 'done' || rung.current.has(timer.id)) continue;
      rung.current.add(timer.id);
      announce(t('cooking.timers.finished', { label: timer.label }), true);
      navigator.vibrate?.([300, 150, 300]);
      beep();
    }
    // A timer that was reset or removed may ring again when started again.
    for (const id of rung.current) {
      const timer = session.timers.find((x) => x.id === id);
      if (!timer || timerStatus(timer, now) !== 'done') rung.current.delete(id);
    }
  }, [session.timers, now, announce, t]);
  return null;
}
