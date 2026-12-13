import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { signedInGuard } from '@/lib';
import { ShoppingListPage } from '@/pages';

function View(): ReactElement {
  return <ShoppingListPage listId={Route.useParams().listId} />;
}

export const Route = createFileRoute('/shopping/$listId')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: View,
});
