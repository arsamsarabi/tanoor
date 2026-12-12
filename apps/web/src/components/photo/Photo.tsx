import { type ReactElement, type ReactNode, useState } from 'react';
import { photoSrcSet, photoUrl } from '@/services';

export interface PhotoProps {
  /** Media id. */
  readonly id: string;
  readonly alt: string;
  /** The `sizes` hint: how wide the photo shows, so the browser picks the thumb or the display size. */
  readonly sizes: string;
  readonly className?: string;
  /** Shown instead when the photo can't be loaded (still processing, or removed). */
  readonly fallback?: ReactNode;
  /** Above the fold (a recipe's cover): load at once. */
  readonly eager?: boolean;
}

/** A stored photo at the size the layout needs; falls back quietly when it can't be shown. */
export function Photo({ id, alt, sizes, className, fallback = null, eager = false }: PhotoProps): ReactElement {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === id) return <>{fallback}</>;
  return (
    <img
      src={photoUrl(id, 'display')}
      srcSet={photoSrcSet(id)}
      sizes={sizes}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={className}
      onError={(): void => setFailed(id)}
    />
  );
}
