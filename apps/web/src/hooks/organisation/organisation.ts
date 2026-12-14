// A cook's categories, tags and collections: lists and create / rename / delete. The three share one shape
// and one set of routes (`/{kind}` and `/{kind}/{id}`), so one set of hooks per kind comes from `kindHooks`.
import type { Schemas } from '@tanoor/api-client';
import type { UseMutationResult } from '@tanstack/react-query';
import { type QueryClient, type UseQueryResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type Category = Schemas['Category'];
export type Tag = Schemas['Tag'];
export type Collection = Schemas['Collection'];
/** What a category, tag or collection looks like in a list: a name and how many recipes carry it. */
export type Label = Category;
export type LabelKind = 'categories' | 'tags' | 'collections';

export const organisationKey = (...rest: (string | number)[]): (string | number)[] => ['organisation', ...rest];

/** Labels, collections and favourites changed: refresh their lists and every list of recipes that shows them. */
export const refreshOrganisation = (qc: QueryClient): Promise<unknown> =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ['organisation'] }),
    qc.invalidateQueries({ queryKey: ['recipes', 'library'] }),
    qc.invalidateQueries({ queryKey: ['recipes', 'collection'] }),
    qc.invalidateQueries({ queryKey: ['explore'] }),
  ]);

export interface KindHooks {
  readonly useList: () => UseQueryResult<Label[], ApiError>;
  readonly useCreate: () => UseMutationResult<Label, ApiError, string>;
  readonly useRename: () => UseMutationResult<Label, ApiError, { id: string; name: string }>;
  readonly useDelete: () => UseMutationResult<void, ApiError, string>;
}

// Category, Tag and Collection have identical shapes, so the `/categories` types stand in for all three.
function kindHooks(kind: LabelKind): KindHooks {
  const path = `/${kind}` as '/categories';
  const itemPath = `/${kind}/{id}` as '/categories/{id}';
  return {
    useList: () =>
      useQuery({
        queryKey: organisationKey(kind),
        queryFn: async (): Promise<Label[]> => unwrap(await api.GET(path)),
      }),
    useCreate: () => {
      const qc = useQueryClient();
      return useMutation<Label, ApiError, string>({
        mutationFn: async (name: string): Promise<Label> => unwrap(await api.POST(path, { body: { name } })),
        onSuccess: () => refreshOrganisation(qc),
      });
    },
    useRename: () => {
      const qc = useQueryClient();
      return useMutation<Label, ApiError, { id: string; name: string }>({
        mutationFn: async ({ id, name }: { id: string; name: string }): Promise<Label> =>
          unwrap(await api.PATCH(itemPath, { params: { path: { id } }, body: { name } })),
        onSuccess: () => refreshOrganisation(qc),
      });
    },
    useDelete: () => {
      const qc = useQueryClient();
      return useMutation<void, ApiError, string>({
        mutationFn: async (id: string): Promise<void> => {
          unwrap(await api.DELETE(itemPath, { params: { path: { id } } }));
        },
        onSuccess: () => refreshOrganisation(qc),
      });
    },
  };
}

const categories = kindHooks('categories');
const tags = kindHooks('tags');
const collections = kindHooks('collections');

/** The cook's categories, with how many recipes each holds. */
export const useCategories: KindHooks['useList'] = categories.useList;
export const useCreateCategory: KindHooks['useCreate'] = categories.useCreate;
/** `mutate({ id, name })`; a name already in use is an ApiError 409. */
export const useRenameCategory: KindHooks['useRename'] = categories.useRename;
/** Recipes keep existing; they just lose the category. */
export const useDeleteCategory: KindHooks['useDelete'] = categories.useDelete;

export const useTags: KindHooks['useList'] = tags.useList;
export const useCreateTag: KindHooks['useCreate'] = tags.useCreate;
export const useRenameTag: KindHooks['useRename'] = tags.useRename;
export const useDeleteTag: KindHooks['useDelete'] = tags.useDelete;

export const useCollections: KindHooks['useList'] = collections.useList;
/** One collection you own or a household shares with you. */
type CollectionDetail = Schemas['CollectionDetail'];

export const useCollection = (id: string): UseQueryResult<CollectionDetail, ApiError> =>
  useQuery({
    queryKey: organisationKey('collections', id),
    queryFn: async (): Promise<CollectionDetail> =>
      unwrap(await api.GET('/collections/{id}', { params: { path: { id } } })),
  });
export const useCreateCollection: KindHooks['useCreate'] = collections.useCreate;
export const useRenameCollection: KindHooks['useRename'] = collections.useRename;
export const useDeleteCollection: KindHooks['useDelete'] = collections.useDelete;
