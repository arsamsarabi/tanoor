import { IconClipboardText } from '@tabler/icons-react';
import { Direction } from 'radix-ui';
import { type ChangeEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { type IngredientDraft, parseIngredientList } from '@/services';
import { TextAreaField } from './fields';

/** "Paste a list": a group's ingredients typed or pasted one per line, then split into editable rows. */
export function PasteList({ onAdd }: { readonly onAdd: (items: IngredientDraft[]) => void }): ReactElement {
  const { t } = useTranslation();
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const items = parseIngredientList(text);
  return (
    <Sheet
      open={open}
      onOpenChange={(next: boolean): void => {
        setOpen(next);
        if (!next) setText('');
      }}
    >
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" className="h-11 px-4">
          <IconClipboardText aria-hidden />
          {t('recipes.editor.ingredients.paste.open')}
        </Button>
      </SheetTrigger>
      <SheetContent side={side} closeLabel={t('recipes.editor.ingredients.paste.close')} className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-heading text-section">{t('recipes.editor.ingredients.paste.title')}</SheetTitle>
          <SheetDescription>{t('recipes.editor.ingredients.paste.intro')}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-6">
          <TextAreaField
            label={t('recipes.editor.ingredients.paste.label')}
            rows={10}
            value={text}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>): void => setText(e.currentTarget.value)}
          />
          <Button
            type="button"
            className="h-11 px-4"
            disabled={items.length === 0}
            onClick={(): void => {
              onAdd(items);
              setOpen(false);
              setText('');
            }}
          >
            {t('recipes.editor.ingredients.paste.add', { count: items.length })}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
