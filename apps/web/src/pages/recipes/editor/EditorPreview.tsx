import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { RecipeContent } from '@/pages/recipes/recipe';
import { draftToDocument, type RecipeDraft } from '@/services';

interface Props {
  readonly draft: RecipeDraft;
  readonly coverRequired?: boolean | undefined;
  /** Shows the draft's errors and opens the tab with the first one. */
  readonly onFix: () => void;
}

/** The unsaved draft as the recipe page shows it, read-only. A draft that can't be saved can't be shown either. */
export function EditorPreview({ draft, coverRequired, onFix }: Props): ReactElement {
  const { t } = useTranslation();
  const result = draftToDocument(draft, coverRequired);
  if (!result.ok)
    return (
      <div className="flex flex-col items-start gap-4 py-6">
        <p>{t('recipes.editor.preview.invalid')}</p>
        <Button type="button" variant="outline" className="h-11 px-4" onClick={onFix}>
          {t('recipes.editor.preview.fix')}
        </Button>
      </div>
    );
  // The page already has its h1; lines don't enter again each time the preview opens.
  return <RecipeContent recipe={result.document} titleAs="p" animate={false} />;
}
