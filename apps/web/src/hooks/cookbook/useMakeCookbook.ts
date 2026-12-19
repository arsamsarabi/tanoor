import { type UseMutationResult, useMutation } from '@tanstack/react-query';
import { type CookbookRequest, fetchCookbook } from '@/services';

/** Asks the server for the PDF and hands it to the browser as a download. */
export function useMakeCookbook(): UseMutationResult<void, Error, CookbookRequest> {
  return useMutation({
    mutationFn: async (request: CookbookRequest): Promise<void> => {
      const { blob, filename } = await fetchCookbook(request);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
    },
  });
}
