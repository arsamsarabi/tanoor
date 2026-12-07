import type { QueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { homeGuard } from '@/lib';
import { HomePage } from '@/pages';

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }: { context: { queryClient: QueryClient } }): Promise<void> => homeGuard(context.queryClient),
  component: HomePage,
});
