import { IconListCheck } from '@tabler/icons-react';
import type { Schemas } from '@tanoor/api-client';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { CookingIngredients } from './CookingIngredients';

/** On phones and tablets the ingredients open from a button; from `lg` they sit beside the step instead. */
export function IngredientsSheet({ recipe }: { readonly recipe: Schemas['Recipe'] }): ReactElement {
  const { t } = useTranslation();
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-12 gap-2 px-4 lg:hidden">
          <IconListCheck aria-hidden />
          {t('cooking.ingredients.open')}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" closeLabel={t('cooking.close')} className="max-h-[85dvh] overflow-y-auto p-4">
        <SheetHeader className="p-0">
          <SheetTitle className="font-heading text-section">{t('cooking.ingredients.title')}</SheetTitle>
        </SheetHeader>
        <CookingIngredients recipe={recipe} />
      </SheetContent>
    </Sheet>
  );
}
