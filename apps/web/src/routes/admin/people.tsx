import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { adminGuard } from '@/lib';
import { PeoplePage } from '@/pages';

export const Route = createFileRoute('/admin/people')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    adminGuard(context.queryClient),
  component: PeoplePage,
});
