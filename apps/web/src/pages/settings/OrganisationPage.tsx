import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LabelManager, LoadError, Page, SectionTabs } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import {
  type KindHooks,
  type Label,
  type LabelKind,
  useCategories,
  useCreateCategory,
  useCreateTag,
  useDeleteCategory,
  useDeleteTag,
  useRenameCategory,
  useRenameTag,
  useTags,
} from '@/hooks';

type Manage = Pick<KindHooks, 'useCreate' | 'useRename' | 'useDelete'>;

function Section({
  kind,
  hooks,
  list,
}: {
  readonly kind: 'categories' | 'tags';
  readonly hooks: Manage;
  readonly list: () => ReturnType<KindHooks['useList']>;
}): ReactElement {
  const { t } = useTranslation();
  const labels = list();
  return (
    <section aria-labelledby={`org-${kind}`} className="flex flex-col gap-4">
      <h2 id={`org-${kind}`} className="font-heading text-section">
        {t(`organisation.${kind}.title`)}
      </h2>
      <p className="text-body text-muted-foreground">{t(`organisation.${kind}.hint`)}</p>
      {labels.data ? (
        <LabelManager kind={kind satisfies LabelKind} hooks={hooks} labels={labels.data satisfies Label[]} />
      ) : labels.isError ? (
        <LoadError message={t(`organisation.${kind}.loadError`)} onRetry={() => void labels.refetch()} />
      ) : (
        <ContentSkeleton>
          {[1, 2].map((n: number) => (
            <SkeletonBlock key={n} className="h-16 w-full" />
          ))}
        </ContentSkeleton>
      )}
    </section>
  );
}

/** The cook's categories and tags: names and counts, create, rename and delete. Deleting never deletes recipes. */
export function OrganisationPage(): ReactElement {
  const { t } = useTranslation();
  return (
    <Page title={t('nav.library')} tabs={<SectionTabs section="library" />}>
      <Section
        kind="categories"
        list={useCategories}
        hooks={{ useCreate: useCreateCategory, useRename: useRenameCategory, useDelete: useDeleteCategory }}
      />
      <div className="border-t pt-8">
        <Section
          kind="tags"
          list={useTags}
          hooks={{ useCreate: useCreateTag, useRename: useRenameTag, useDelete: useDeleteTag }}
        />
      </div>
    </Page>
  );
}
