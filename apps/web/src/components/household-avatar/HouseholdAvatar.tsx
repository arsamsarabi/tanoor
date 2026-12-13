import { type ReactElement, useState } from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { initials } from '@/components/user-avatar';
import { cn } from '@/lib/utils';
import { photoUrl } from '@/services';

/**
 * The household's picture, else its initials. Members may read the picture but not the upload's state, so
 * this tries the image and falls back while it is not there. `preview` stands in just after an upload.
 */
export function HouseholdAvatar({
  name,
  image,
  preview,
  className,
}: {
  readonly name: string;
  readonly image: string | null;
  readonly preview?: string | null;
  readonly className?: string;
}): ReactElement {
  const src = preview ?? (image ? photoUrl(image, 'thumb') : null);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Avatar className={className}>
      {src && failed !== src ? (
        <img src={src} alt="" className="size-full rounded-full object-cover" onError={(): void => setFailed(src)} />
      ) : (
        <AvatarFallback className={cn('bg-secondary font-medium text-secondary-foreground', className && 'text-[1em]')}>
          {initials(name)}
        </AvatarFallback>
      )}
    </Avatar>
  );
}
