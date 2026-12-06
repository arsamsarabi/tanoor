import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { RecipePage } from '@/pages';

function View(): ReactElement {
  return <RecipePage recipeId={Route.useParams().recipeId} />;
}

// Signed out too: Unlisted and Public recipes are readable by anyone; the API answers 404 otherwise.
export const Route = createFileRoute('/recipes/$recipeId/')({ component: View });
