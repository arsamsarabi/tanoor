import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { signedInGuard } from '@/lib';
import { EditRecipePage } from '@/pages';

function Edit(): ReactElement {
  return <EditRecipePage recipeId={Route.useParams().recipeId} />;
}

export const Route = createFileRoute('/recipes/$recipeId/edit')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: Edit,
});
