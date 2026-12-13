import type { Schemas } from '@tanoor/api-client';
import type { ReactElement } from 'react';
import { ConverterSheet } from '@/components';
import { converterLines } from '@/services';
import { useCookingSession } from './CookingSession';

/** The converter while cooking: the recipe's lines fill it at the scale being cooked. */
export function CookingConverter({ recipe }: { readonly recipe: Schemas['Recipe'] }): ReactElement {
  const { session } = useCookingSession();
  return <ConverterSheet lines={converterLines(recipe.recipeIngredient, session.factor)} className="h-12 gap-2 px-4" />;
}
