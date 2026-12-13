import { IconScale } from '@tabler/icons-react';
import { Direction } from 'radix-ui';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import type { ConverterLine } from '@/services';
import { Converter } from './Converter';

/** The converter beside a recipe, without leaving it, filled from its ingredient lines on request. */
export function ConverterSheet({
  lines,
  className,
}: {
  readonly lines: readonly ConverterLine[];
  readonly className?: string;
}): ReactElement {
  const { t } = useTranslation();
  // Opens from the inline-end edge: the right in LTR, the left in RTL.
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className={className}>
          <IconScale aria-hidden />
          {t('converter.open')}
        </Button>
      </SheetTrigger>
      <SheetContent
        side={side}
        closeLabel={t('converter.close')}
        className="overflow-y-auto p-4 data-[side=left]:w-full data-[side=right]:w-full"
      >
        <SheetHeader className="p-0">
          <SheetTitle className="font-heading text-section">{t('converter.title')}</SheetTitle>
          <SheetDescription>{t('converter.intro')}</SheetDescription>
        </SheetHeader>
        <Converter lines={lines} />
      </SheetContent>
    </Sheet>
  );
}
