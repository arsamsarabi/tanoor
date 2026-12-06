import type { ReactElement, ReactNode } from 'react';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib';

interface AuthCardProps {
  readonly title: string;
  readonly children: ReactNode;
  /** Links under the form, such as "New here? Create an account". */
  readonly footer?: ReactNode;
  readonly className?: string;
}

/** The centred card every account page sits in. */
export function AuthCard({ title, children, footer, className }: AuthCardProps): ReactElement {
  return (
    <main className="px-4 pb-12">
      <Card className={cn('mx-auto mt-8 w-full max-w-sm sm:mt-16', className)}>
        <CardHeader>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">{children}</CardContent>
        {footer ? <CardFooter className="flex-wrap items-center gap-x-2">{footer}</CardFooter> : null}
      </Card>
    </main>
  );
}
