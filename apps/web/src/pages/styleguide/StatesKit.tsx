import { IconDownload } from '@tabler/icons-react';
import { type ReactElement, type ReactNode, useState } from 'react';
import { EmptyState, LoadError } from '@/components';
import { ContentSkeleton, SkeletonBlock } from '@/components/smoothui/content-skeleton';
import { Button } from '@/components/ui/button';
import { toastSuccess } from '@/lib';

function Demo({ name, children }: { readonly name: string; readonly children: ReactNode }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl border p-4">
      <h3 className="text-group">{name}</h3>
      {children}
    </div>
  );
}

/** The states kit from the guide's Patterns → States: loading, empty, error and a toast. Demo copy is literal. */
export function StatesKit(): ReactElement {
  // LoadError focuses itself when it mounts, so it waits for a press rather than stealing focus on page load.
  const [showError, setShowError] = useState(false);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Demo name="Content skeleton">
        <ContentSkeleton label="Loading the sample">
          <SkeletonBlock className="h-9 w-2/3" />
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-4/5" />
          <SkeletonBlock className="h-11 w-24" />
        </ContentSkeleton>
      </Demo>

      <Demo name="Empty state">
        <EmptyState
          message="No recipes match these filters."
          action={
            <Button variant="outline" className="h-11 px-6">
              Clear all
            </Button>
          }
        />
      </Demo>

      <Demo name="Empty state, first use">
        <EmptyState
          title="Your recipes will live here"
          message="Paste a link to a recipe, or write down one you already know."
          action={
            <Button className="h-11 px-6">
              <IconDownload aria-hidden />
              Import from a link
            </Button>
          }
        />
      </Demo>

      <Demo name="Load error">
        {showError ? (
          <LoadError message="Couldn't load your recipes." onRetry={() => setShowError(false)} />
        ) : (
          <div>
            <Button variant="outline" className="h-11 px-6" onClick={() => setShowError(true)}>
              Show error
            </Button>
          </div>
        )}
      </Demo>

      <Demo name="Toast">
        <div>
          <Button variant="outline" className="h-11 px-6" onClick={() => toastSuccess('Saved Red lentil dal.')}>
            Show a toast
          </Button>
        </div>
      </Demo>
    </div>
  );
}
