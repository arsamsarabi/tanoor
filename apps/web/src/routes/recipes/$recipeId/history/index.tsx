import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { signedInGuard } from '@/lib';
import { HistoryPage } from '@/pages';

function History(): ReactElement {
  return <HistoryPage recipeId={Route.useParams().recipeId} />;
}

export const Route = createFileRoute('/recipes/$recipeId/history/')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: History,
});
