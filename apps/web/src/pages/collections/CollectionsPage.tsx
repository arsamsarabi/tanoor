import type { ComponentProps, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { LabelManager, LoadError, Page, SectionTabs } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { useCollections, useCreateCollection, useDeleteCollection, useRenameCollection } from '@/hooks';

const HOOKS: ComponentProps<typeof LabelManager>['hooks'] = {
  useCreate: useCreateCollection,
  useRename: useRenameCollection,
  useDelete: useDeleteCollection,
};

/** The signed-in cook's collections: create, rename, delete, and open one. */
export function CollectionsPage(): ReactElement {
  const { t } = useTranslation();
  const collections = useCollections();
  return (
    <Page title={t('nav.library')} tabs={<SectionTabs section="library" />}>
      {collections.data ? (
        <LabelManager kind="collections" hooks={HOOKS} labels={collections.data} linkToCollections />
      ) : collections.isError ? (
        <LoadError message={t('organisation.collections.loadError')} onRetry={() => void collections.refetch()} />
      ) : (
        <ContentSkeleton>
          {[1, 2, 3].map((n: number) => (
            <SkeletonBlock key={n} className="h-16 w-full" />
          ))}
        </ContentSkeleton>
      )}
    </Page>
  );
}
