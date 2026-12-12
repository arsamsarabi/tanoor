import { IconFolders } from '@tabler/icons-react';
import { Direction } from 'radix-ui';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, NameForm } from '@/components';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import {
  type Label as Named,
  type RecipeOrganisation,
  useAddToCollection,
  useCategories,
  useCollections,
  useCreateCategory,
  useCreateCollection,
  useCreateTag,
  useRemoveFromCollection,
  useSetRecipeLabels,
  useTags,
} from '@/hooks';

const NONE = 'none';

/** The owner's private filing: one category (or none) and any tags, saved as each changes. */
function LabelsSection({
  recipeId,
  org,
}: {
  readonly recipeId: string;
  readonly org: RecipeOrganisation;
}): ReactElement {
  const { t } = useTranslation();
  const categories = useCategories().data ?? [];
  const tags = useTags().data ?? [];
  const setLabels = useSetRecipeLabels(recipeId);
  const createCategory = useCreateCategory();
  const createTag = useCreateTag();
  const categoryId = org.category?.id ?? null;
  const tagIds = org.tags.map((x: { id: string }) => x.id);
  const save = (next: { categoryId?: string | null; tagIds?: string[] }): Promise<unknown> =>
    setLabels.mutateAsync({ categoryId, tagIds, ...next });
  return (
    <section aria-labelledby="org-labels" className="flex flex-col gap-4">
      <h3 id="org-labels" className="font-heading text-base font-medium">
        {t('organisation.sheet.labels')}
      </h3>
      <p className="text-small text-muted-foreground">{t('organisation.sheet.labelsHint')}</p>
      {setLabels.isError ? <FormError message={t('organisation.saveError')} /> : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="org-category">{t('organisation.sheet.category')}</Label>
        <Select
          value={categoryId ?? NONE}
          onValueChange={(v: string): void => void save({ categoryId: v === NONE ? null : v }).catch(() => undefined)}
        >
          <SelectTrigger id="org-category" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={NONE}>{t('organisation.sheet.noCategory')}</SelectItem>
            {categories.map((c: Named) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <NameForm
        kind="categories"
        label={t('organisation.categories.newLabel')}
        submitLabel={t('organisation.categories.add')}
        onSubmit={async (name: string): Promise<void> => {
          const created = await createCategory.mutateAsync(name);
          await save({ categoryId: created.id });
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">{t('organisation.sheet.tags')}</legend>
        {tags.length ? null : <p className="text-small text-muted-foreground">{t('organisation.tags.empty')}</p>}
        {tags.map((tag: Named) => (
          <Label key={tag.id} className="min-h-11 gap-3 font-normal">
            <Checkbox
              checked={tagIds.includes(tag.id)}
              onCheckedChange={(on: boolean | 'indeterminate'): void =>
                void save({
                  tagIds: on === true ? [...tagIds, tag.id] : tagIds.filter((i: string) => i !== tag.id),
                }).catch(() => undefined)
              }
            />
            {tag.name}
          </Label>
        ))}
      </fieldset>
      <NameForm
        kind="tags"
        label={t('organisation.tags.newLabel')}
        submitLabel={t('organisation.tags.add')}
        onSubmit={async (name: string): Promise<void> => {
          const created = await createTag.mutateAsync(name);
          await save({ tagIds: [...tagIds, created.id] });
        }}
      />
    </section>
  );
}

/** Any signed-in viewer's collections: a checkbox each, applied at once, and a way to start a new one. */
function CollectionsSection({
  recipeId,
  org,
}: {
  readonly recipeId: string;
  readonly org: RecipeOrganisation;
}): ReactElement {
  const { t } = useTranslation();
  const collections = useCollections().data ?? [];
  const add = useAddToCollection();
  const remove = useRemoveFromCollection();
  const create = useCreateCollection();
  const member = new Set(org.collections.map((c: { id: string }) => c.id));
  return (
    <section aria-labelledby="org-collections" className="flex flex-col gap-3">
      <h3 id="org-collections" className="font-heading text-base font-medium">
        {t('organisation.sheet.collections')}
      </h3>
      {add.isError || remove.isError ? <FormError message={t('organisation.saveError')} /> : null}
      {collections.length ? null : (
        <p className="text-small text-muted-foreground">{t('organisation.collections.empty')}</p>
      )}
      <div className="flex flex-col gap-1">
        {collections.map((c: Named) => (
          <Label key={c.id} className="min-h-11 gap-3 font-normal">
            <Checkbox
              checked={member.has(c.id)}
              onCheckedChange={(on: boolean | 'indeterminate'): void =>
                (on === true ? add : remove).mutate({ collectionId: c.id, recipeId })
              }
            />
            {c.name}
          </Label>
        ))}
      </div>
      <NameForm
        kind="collections"
        label={t('organisation.collections.newLabel')}
        submitLabel={t('organisation.collections.add')}
        onSubmit={async (name: string): Promise<void> => {
          const created = await create.mutateAsync(name);
          await add.mutateAsync({ collectionId: created.id, recipeId });
        }}
      />
    </section>
  );
}

/**
 * The Organise Sheet on a recipe: the owner files it (category, tags) and anyone signed in saves it to collections.
 * Every change applies at once, so there is no Save button.
 */
export function OrganiseSheet({
  recipeId,
  isOwner,
  org,
}: {
  readonly recipeId: string;
  readonly isOwner: boolean;
  readonly org: RecipeOrganisation;
}): ReactElement {
  const { t } = useTranslation();
  // Opens from the inline-end edge: the right in LTR, the left in RTL.
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" className="h-11 px-4">
          <IconFolders aria-hidden />
          {t('organisation.sheet.open')}
        </Button>
      </SheetTrigger>
      <SheetContent side={side} closeLabel={t('organisation.sheet.close')} className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-heading text-section">{t('organisation.sheet.title')}</SheetTitle>
          <SheetDescription>{t('organisation.sheet.intro')}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-8 px-4 pb-6">
          {isOwner ? <LabelsSection recipeId={recipeId} org={org} /> : null}
          <CollectionsSection recipeId={recipeId} org={org} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
