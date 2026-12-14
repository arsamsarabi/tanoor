import { type UseMutationResult, useMutation, useQueryClient } from '@tanstack/react-query';
import { type ImportResult, importExport } from '@/services';

export interface ImportRequest {
  readonly file: File;
  readonly updateChanged: boolean;
}

/** Imports an export. It can touch recipes, lists and filing, so everything cached is refetched. */
export function useImportExport(): UseMutationResult<ImportResult, Error, ImportRequest> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, updateChanged }: ImportRequest): Promise<ImportResult> => importExport(file, updateChanged),
    onSettled: (): Promise<void> => qc.invalidateQueries(),
  });
}
