import { Direction } from 'radix-ui';
import { type ReactElement, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FormError, LoadError, NameForm } from '@/components';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  type Label as Named,
  type RecipeOrganisation,
  useAddToCollection,
  useCategories,
  useCollections,
  useCreateCategory,
  useCreateCollection,
  useCreateTag,
  useLabelEditor,
  useRemoveFromCollection,
  useTags,
} from '@/hooks';
import { announce } from '@/lib';

const NONE = 'none';

/** What a list section shows until its list has loaded: a quiet line, or the failure with a retry. */
function Pending({
  query,
  errorMessage,
}: {
  readonly query: { isError: boolean; refetch: () => unknown };
  readonly errorMessage: string;
}): ReactElement {
  const { t } = useTranslation();
  return query.isError ? (
    <LoadError message={errorMessage} onRetry={(): void => void query.refetch()} />
  ) : (
    <p role="status" className="text-small text-muted-foreground">
      {t('organisation.sheet.loading')}
    </p>
  );
}

/** The owner's private filing: one category (or none) and any tags, saved as each changes. */
function LabelsSection({
  recipeId,
  org,
}: {
  readonly recipeId: string;
  readonly org: RecipeOrganisation;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const categories = useCategories();
  const tags = useTags();
  const editor = useLabelEditor(recipeId);
  const createCategory = useCreateCategory();
  const createTag = useCreateTag();
  const categoryId = org.category?.id ?? null;
  const tagIds = org.tags.map((x: { id: string }) => x.id);
  const failed = (): void => undefined;
  return (
    <section aria-labelledby={`${id}-labels`} className="flex flex-col gap-4">
      <h3 id={`${id}-labels`} className="font-heading text-base font-medium">
        {t('organisation.sheet.labels')}
      </h3>
      <p className="text-small text-muted-foreground">{t('organisation.sheet.labelsHint')}</p>
      {editor.isError ? <FormError message={t('organisation.saveError')} /> : null}
      {categories.data ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-category`}>{t('organisation.sheet.category')}</Label>
          <Select
            value={categoryId ?? NONE}
            onValueChange={(v: string): void => void editor.setCategory(v === NONE ? null : v).catch(failed)}
          >
            <SelectTrigger id={`${id}-category`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value={NONE}>{t('organisation.sheet.noCategory')}</SelectItem>
              {categories.data.map((c: Named) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <Pending query={categories} errorMessage={t('organisation.categories.loadError')} />
      )}
      <NameForm
        kind="categories"
        label={t('organisation.categories.newLabel')}
        submitLabel={t('organisation.categories.add')}
        onSubmit={async (name: string): Promise<void> => {
          const created = await createCategory.mutateAsync(name);
          await editor.setCategory(created.id);
          announce(t('organisation.created', { name }));
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">{t('organisation.sheet.tags')}</legend>
        {tags.data ? (
          <>
            {tags.data.length ? null : (
              <p className="text-small text-muted-foreground">{t('organisation.tags.empty')}</p>
            )}
            {tags.data.map((tag: Named) => (
              <Label key={tag.id} className="min-h-11 gap-3 font-normal">
                <Checkbox
                  checked={tagIds.includes(tag.id)}
                  onCheckedChange={(on: boolean | 'indeterminate'): void =>
                    void editor.setTag(tag.id, on === true).catch(failed)
                  }
                />
                {tag.name}
              </Label>
            ))}
          </>
        ) : (
          <Pending query={tags} errorMessage={t('organisation.tags.loadError')} />
        )}
      </fieldset>
      <NameForm
        kind="tags"
        label={t('organisation.tags.newLabel')}
        submitLabel={t('organisation.tags.add')}
        onSubmit={async (name: string): Promise<void> => {
          const created = await createTag.mutateAsync(name);
          await editor.setTag(created.id, true);
          announce(t('organisation.created', { name }));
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
  const id = useId();
  const collections = useCollections();
  const add = useAddToCollection();
  const remove = useRemoveFromCollection();
  const create = useCreateCollection();
  const member = new Set(org.collections.map((c: { id: string }) => c.id));
  return (
    <section aria-labelledby={`${id}-collections`} className="flex flex-col gap-3">
      <h3 id={`${id}-collections`} className="font-heading text-base font-medium">
        {t('organisation.sheet.collections')}
      </h3>
      {add.isError || remove.isError ? <FormError message={t('organisation.saveError')} /> : null}
      {collections.data ? (
        <>
          {collections.data.length ? null : (
            <p className="text-small text-muted-foreground">{t('organisation.collections.empty')}</p>
          )}
          <div className="flex flex-col gap-1">
            {collections.data.map((c: Named) => (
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
        </>
      ) : (
        <Pending query={collections} errorMessage={t('organisation.collections.loadError')} />
      )}
      {org.sharedCollections.length ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="font-medium">{t('organisation.sheet.shared')}</legend>
          <p className="text-small text-muted-foreground">{t('organisation.sheet.sharedHint')}</p>
          {org.sharedCollections.map((c: RecipeOrganisation['sharedCollections'][number]) => (
            <Label key={c.id} className="min-h-11 gap-3 font-normal">
              <Checkbox
                checked={c.holds}
                onCheckedChange={(on: boolean | 'indeterminate'): void =>
                  (on === true ? add : remove).mutate({ collectionId: c.id, recipeId })
                }
              />
              {t('organisation.sheet.sharedName', { name: c.name, owner: c.ownerName })}
            </Label>
          ))}
        </fieldset>
      ) : null}
      <NameForm
        kind="collections"
        label={t('organisation.collections.newLabel')}
        submitLabel={t('organisation.collections.add')}
        onSubmit={async (name: string): Promise<void> => {
          const created = await create.mutateAsync(name);
          await add.mutateAsync({ collectionId: created.id, recipeId });
          announce(t('organisation.created', { name }));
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
  open,
  onOpenChange,
  onCloseAutoFocus,
}: {
  readonly recipeId: string;
  readonly isOwner: boolean;
  readonly org: RecipeOrganisation;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCloseAutoFocus: (e: Event) => void;
}): ReactElement {
  const { t } = useTranslation();
  // Opens from the inline-end edge: the right in LTR, the left in RTL.
  const side = Direction.useDirection() === 'rtl' ? 'left' : 'right';
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={side}
        closeLabel={t('organisation.sheet.close')}
        className="overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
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
