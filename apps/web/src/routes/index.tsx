import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { exploreGuard, welcomeGuard } from '@/lib';
import { ExplorePage } from '@/pages';
import { exploreSearchSchema } from '@/schemas';

export const Route = createFileRoute('/')({
  validateSearch: exploreSearchSchema,
  beforeLoad: async ({ context }: { context: { queryClient: QueryClient } }): Promise<void> => {
    await exploreGuard(context.queryClient);
    await welcomeGuard(context.queryClient);
  },
  component: ExplorePage,
});
