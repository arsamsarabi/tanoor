import { createFileRoute } from '@tanstack/react-router';
import { OfflinePage } from '@/pages';

// No guard: it lists what this device holds, and must open with no network and no session check.
export const Route = createFileRoute('/offline')({ component: OfflinePage });
