import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { signedInGuard } from '@/lib';
import { VersionPage } from '@/pages';

function Version(): ReactElement {
  const { recipeId, version } = Route.useParams();
  return <VersionPage recipeId={recipeId} version={Number(version)} />;
}

export const Route = createFileRoute('/recipes/$recipeId/history/$version')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: Version,
});
