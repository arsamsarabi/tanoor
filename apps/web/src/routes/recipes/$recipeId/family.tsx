import { createFileRoute } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { FamilyTreePage } from '@/pages';

function View(): ReactElement {
  return <FamilyTreePage recipeId={Route.useParams().recipeId} />;
}

// Signed out too: the API answers 404 unless the viewer may read the recipe, and lists only what they may see.
export const Route = createFileRoute('/recipes/$recipeId/family')({ component: View });
