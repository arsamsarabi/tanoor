import type { ReactElement } from 'react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useMediaAsset } from '@/hooks/media';
import { cn } from '@/lib/utils';
import { photoUrl } from '@/services';

/** Up to two initials from the cook's name: "Ada Lovelace" → "AL". */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
}

/**
 * Your photo, else your initials. Only its owner may read a profile photo, so this is for the signed-in
 * cook; it shows the initials until the upload's sizes are made.
 */
export function UserAvatar({
  name,
  image,
  className,
}: {
  readonly name: string;
  readonly image: string | null | undefined;
  readonly className?: string;
}): ReactElement {
  const asset = useMediaAsset(image ?? null);
  return (
    <Avatar className={className}>
      {image && asset.data?.state === 'ready' ? (
        <img src={photoUrl(image, 'thumb')} alt="" className="size-full rounded-full object-cover" />
      ) : (
        <AvatarFallback className={cn('bg-secondary font-medium text-secondary-foreground', className && 'text-[1em]')}>
          {initials(name)}
        </AvatarFallback>
      )}
    </Avatar>
  );
}
