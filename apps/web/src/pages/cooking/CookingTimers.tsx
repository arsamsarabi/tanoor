import { IconPlayerPause, IconPlayerPlay, IconRefresh, IconX } from '@tabler/icons-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatClock, formatSpan, remainingMs, type Timer, timerStatus } from '@/services';
import { useCookingSession } from './CookingSession';

function TimerRow({ timer }: { readonly timer: Timer }): ReactElement {
  const { t } = useTranslation();
  const { dispatch, now } = useCookingSession();
  const status = timerStatus(timer, now);
  const total = formatSpan(Math.round(timer.durationMs / 1000), t);
  const id = timer.id;
  const act = (type: 'pauseTimer' | 'resumeTimer'): void => dispatch({ type, id, now: Date.now() });
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-xl border p-3',
        status === 'done' && 'border-2 border-foreground bg-muted',
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-body font-semibold">{timer.label}</p>
        <p className="text-small text-muted-foreground">
          {t(`cooking.timers.status.${status}`)} · {total}
        </p>
      </div>
      {/* role="timer" is not a live region: the countdown is read on demand, and announced only when it ends. */}
      <p role="timer" aria-label={timer.label} className="font-heading text-title tabular-nums">
        {formatClock(remainingMs(timer, now))}
      </p>
      <div className="flex gap-2">
        {status === 'running' ? (
          <Button
            type="button"
            variant="outline"
            className="h-12 px-4"
            aria-label={`${t('cooking.timers.pause')}: ${timer.label}`}
            onClick={() => act('pauseTimer')}
          >
            <IconPlayerPause aria-hidden />
            {t('cooking.timers.pause')}
          </Button>
        ) : status === 'paused' || status === 'idle' ? (
          <Button
            type="button"
            variant="outline"
            className="h-12 px-4"
            aria-label={`${t(status === 'idle' ? 'cooking.timers.startIdle' : 'cooking.timers.resume')}: ${timer.label}`}
            onClick={() => act('resumeTimer')}
          >
            <IconPlayerPlay aria-hidden />
            {t(status === 'idle' ? 'cooking.timers.startIdle' : 'cooking.timers.resume')}
          </Button>
        ) : null}
        {status !== 'idle' ? (
          <Button
            type="button"
            variant="outline"
            className="h-12 px-4"
            aria-label={`${t('cooking.timers.reset')}: ${timer.label}`}
            onClick={() => dispatch({ type: 'resetTimer', id })}
          >
            <IconRefresh aria-hidden />
            {t('cooking.timers.reset')}
          </Button>
        ) : null}
        <Button
          type="button"
          variant={status === 'done' ? 'default' : 'outline'}
          className="h-12 px-4"
          aria-label={`${t(status === 'done' ? 'cooking.timers.dismiss' : 'cooking.timers.remove')}: ${timer.label}`}
          onClick={() => dispatch({ type: 'removeTimer', id })}
        >
          <IconX aria-hidden />
          {t(status === 'done' ? 'cooking.timers.dismiss' : 'cooking.timers.remove')}
        </Button>
      </div>
    </li>
  );
}

/** Every timer of this sitting, always on screen so a running one is never out of sight. */
export function CookingTimers(): ReactElement | null {
  const { t } = useTranslation();
  const { session } = useCookingSession();
  if (session.timers.length === 0) return null;
  return (
    <section aria-label={t('cooking.timers.title')} className="mx-4 md:mx-8">
      <ul className="flex flex-col gap-2">
        {session.timers.map((timer) => (
          <TimerRow key={timer.id} timer={timer} />
        ))}
      </ul>
    </section>
  );
}
