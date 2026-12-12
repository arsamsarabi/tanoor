import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { exploreGuard } from '@/lib';
import { ExplorePage } from '@/pages';
import { exploreSearchSchema } from '@/schemas';

export const Route = createFileRoute('/')({
  validateSearch: exploreSearchSchema,
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    exploreGuard(context.queryClient),
  component: ExplorePage,
});
