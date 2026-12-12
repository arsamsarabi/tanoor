import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { signedInGuard } from '@/lib';
import { LibraryPage } from '@/pages';
import { librarySearchSchema } from '@/schemas';

export const Route = createFileRoute('/recipes/')({
  validateSearch: librarySearchSchema,
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: LibraryPage,
});
