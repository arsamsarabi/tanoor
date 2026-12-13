import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { signedInGuard } from '@/lib';
import { NewRecipePage } from '@/pages';
import { newRecipeSearchSchema } from '@/schemas';

export const Route = createFileRoute('/recipes/new')({
  validateSearch: newRecipeSearchSchema,
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> =>
    signedInGuard(context.queryClient),
  component: NewRecipePage,
});
