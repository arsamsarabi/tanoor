import { createFileRoute } from '@tanstack/react-router';
import { StyleguidePage } from '@/pages';

// Static and unlinked; works signed out and on an instance not yet set up (see setupRedirect).
export const Route = createFileRoute('/styleguide')({ component: StyleguidePage });
