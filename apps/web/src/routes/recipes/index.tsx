import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { signedInGuard, welcomeGuard } from '@/lib';
import { LibraryPage } from '@/pages';
import { librarySearchSchema } from '@/schemas';

export const Route = createFileRoute('/recipes/')({
  validateSearch: librarySearchSchema,
  beforeLoad: async ({ context }: { context: { queryClient: QueryClient } }): Promise<void> => {
    await signedInGuard(context.queryClient);
    await welcomeGuard(context.queryClient);
  },
  component: LibraryPage,
});
