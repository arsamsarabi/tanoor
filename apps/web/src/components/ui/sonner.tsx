import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from 'lucide-react';
import type { CSSProperties, ReactElement } from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

// Adapted from shadcn's sonner: no next-themes. Colours, radius, font and shadow come from our tokens, which already
// follow the palette, so Sonner's own light/dark theme only reaches parts we don't use (descriptions, close buttons).
// Toasts sit at the bottom centre, above the floating dock and the safe-area inset.
const ABOVE_DOCK = 'calc(6rem + env(safe-area-inset-bottom))';

const Toaster = ({ ...props }: ToasterProps): ReactElement => {
  return (
    <Sonner
      position="bottom-center"
      offset={{ bottom: ABOVE_DOCK }}
      mobileOffset={{ bottom: ABOVE_DOCK }}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius-lg)',
          fontFamily: 'var(--font-sans)',
        } as CSSProperties
      }
      // Inline, because Sonner's unlayered CSS outranks Tailwind's utilities layer.
      toastOptions={{ style: { boxShadow: 'var(--shadow-float)' } }}
      {...props}
    />
  );
};

export { Toaster };
