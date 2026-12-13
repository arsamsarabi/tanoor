import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { signedInGuard } from '@/lib';
import { EditRecipePage } from '@/pages';

function Edit(): ReactElement {
  return <EditRecipePage recipeId={Route.useParams().recipeId} tab={Route.useSearch().tab} />;
}

export const Route = createFileRoute('/recipes/$recipeId/edit')({
  // The share sheet links straight to Photos when a cover is missing.
  validateSearch: (s: Record<string, unknown>): { tab?: 'photos' } => (s.tab === 'photos' ? { tab: 'photos' } : {}),
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: Edit,
});
