import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { signedInGuard } from '@/lib';
import { CollectionPage } from '@/pages';
import { librarySearchSchema } from '@/schemas';

function View(): ReactElement {
  return <CollectionPage collectionId={Route.useParams().collectionId} />;
}

export const Route = createFileRoute('/collections/$collectionId')({
  validateSearch: librarySearchSchema,
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: View,
});
