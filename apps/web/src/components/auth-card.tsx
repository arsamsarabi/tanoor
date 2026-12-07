import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib';
import { LoadError } from './load-error';

interface AuthCardProps {
  readonly title: string;
  readonly children: ReactNode;
  /** Links under the form, such as "New here? Create an account". */
  readonly footer?: ReactNode;
  readonly className?: string;
}

/** The calm centred card every account page sits in: the brand mark, the title, then the form. */
export function AuthCard({ title, children, footer, className }: AuthCardProps): ReactElement {
  return (
    <main className="px-4 pt-8 pb-12 sm:pt-16">
      <Card
        className={cn(
          'mx-auto w-full max-w-md gap-6 border text-base ring-0 [--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(8)]',
          className,
        )}
      >
        <CardHeader className="justify-items-center gap-3 text-center">
          {/* Decorative: the header's logo link already names Tanoor. */}
          <img alt="" className="size-12" src="/images/dark/logo-hat.png" />
          <h1 className="font-heading text-title">{title}</h1>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">{children}</CardContent>
        {footer ? (
          <CardFooter className="flex-wrap items-center justify-center gap-x-2 bg-transparent py-3">
            {footer}
          </CardFooter>
        ) : null}
      </Card>
    </main>
  );
}

/** An account page waiting on what it needs: a form-shaped skeleton, or the load error with Try again. */
export function AuthCardFallback({
  title,
  error,
  onRetry,
  className,
}: {
  readonly title: string;
  readonly error: boolean;
  readonly onRetry: () => void;
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <AuthCard title={title} className={className}>
      {error ? (
        <LoadError message={t('auth.errors.instance')} onRetry={onRetry} />
      ) : (
        <ContentSkeleton>
          {[1, 2].map((n: number) => (
            <div key={n} className="flex flex-col gap-2">
              <SkeletonBlock className="h-4 w-24" />
              <SkeletonBlock className="h-11" />
            </div>
          ))}
          <SkeletonBlock className="h-11" />
        </ContentSkeleton>
      )}
    </AuthCard>
  );
}
