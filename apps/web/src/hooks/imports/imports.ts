// Import server state. Usage: `const imports = useImports()` lists yours and polls while one is running.
import type { Schemas } from '@tanoor/api-client';
import { type Query, type UseQueryResult, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ApiError, api, unwrap } from '@/api';

export type RecipeImport = Schemas['RecipeImport'];

export const importRunning = (i: RecipeImport): boolean => i.state === 'pending' || i.state === 'processing';

const KEY: string[] = ['imports'];

export const useImports = (): UseQueryResult<RecipeImport[], ApiError> =>
  useQuery<RecipeImport[], ApiError>({
    queryKey: KEY,
    queryFn: async (): Promise<RecipeImport[]> => unwrap(await api.GET('/imports')),
    refetchInterval: (q: Query<RecipeImport[], ApiError>): number | false =>
      q.state.data?.some(importRunning) ? 1500 : false,
  });

// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useCreateImport() {
  const qc = useQueryClient();
  return useMutation<RecipeImport, ApiError, string>({
    mutationFn: async (url: string): Promise<RecipeImport> => unwrap(await api.POST('/imports', { body: { url } })),
    onSuccess: (created: RecipeImport) => {
      qc.setQueryData<RecipeImport[]>(KEY, (list) => [created, ...(list ?? []).filter((i) => i.id !== created.id)]);
      return qc.invalidateQueries({ queryKey: KEY });
    },
  });
}

export type AiImportInput =
  | { kind: 'text'; text: string }
  | { kind: 'link'; url: string }
  | { kind: 'photo'; file: File };

/** AI import answers with the draft in one request; it opens as soon as it is made. */
// biome-ignore lint/nursery/useExplicitType: TanStack infers the mutation's types from the function.
export function useAiImport() {
  const qc = useQueryClient();
  return useMutation<Schemas['AiImportResult'], ApiError, AiImportInput>({
    mutationFn: async (input: AiImportInput): Promise<Schemas['AiImportResult']> => {
      if (input.kind === 'photo') {
        const form = new FormData();
        form.append('file', input.file, input.file.name);
        return unwrap(
          await api.POST('/imports/ai/photo', {
            // The generated type describes the form's field; the body sent is the FormData itself.
            body: form as never,
            bodySerializer: (body: unknown): FormData => body as FormData,
          }),
        );
      }
      return unwrap(await api.POST('/imports/ai', { body: input }));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recipes'] }),
  });
}
