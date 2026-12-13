import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { signedInGuard } from '@/lib';
import { ShoppingListsPage } from '@/pages';

export const Route = createFileRoute('/shopping/')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: ShoppingListsPage,
});
