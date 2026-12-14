import { IconShare } from '@tabler/icons-react';
import type { ResourceType } from '@tanoor/core/households';
import { Direction } from 'radix-ui';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { HouseholdShare } from './HouseholdShare';

/** A "Share with household" button and its sheet, for pages with no share sheet of their own. */
export function HouseholdShareSheet({
  resourceType,
  resourceId,
  name,
  variant,
}: {
  readonly resourceType: ResourceType;
  readonly resourceId: string;
  readonly name: string;
  readonly variant?: 'pantry';
}): ReactElement {
  const { t } = useTranslation();
  // Opens from the inline-end edge: the right in LTR, the left in RTL.
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-11 px-4 self-start">
          <IconShare aria-hidden />
          {t('households.share.open')}
        </Button>
      </SheetTrigger>
      <SheetContent side={side} closeLabel={t('households.share.close')} className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-heading text-section">
            {variant ? t('households.share.pantryTitle') : t('households.share.title', { name })}
          </SheetTitle>
          <SheetDescription>{t('households.share.intro')}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          <HouseholdShare resourceType={resourceType} resourceId={resourceId} {...(variant ? { variant } : {})} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
