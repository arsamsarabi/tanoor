import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { PublicProfilePage } from '@/pages';

function View(): ReactElement {
  return <PublicProfilePage handle={Route.useParams().handle} />;
}

// Signed out too: a cook's page is open to anyone the instance lets into Explore; the API answers 401 or 404 otherwise.
export const Route = createFileRoute('/u/$handle')({ component: View });
