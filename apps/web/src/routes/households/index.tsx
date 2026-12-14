import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { signedInGuard } from '@/lib';
import { HouseholdsPage } from '@/pages';

export const Route = createFileRoute('/households/')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: HouseholdsPage,
});
