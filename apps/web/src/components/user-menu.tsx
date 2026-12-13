import {
  IconAdjustmentsHorizontal,
  IconCloudDownload,
  IconFlag,
  IconFolders,
  IconLogout,
  IconScale,
  IconShield,
  IconTags,
} from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Session } from '@/api';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { isAdmin } from '@/hooks';

/** Up to two initials from the cook's name: "Ada Lovelace" → "AL". */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
}

interface UserMenuProps {
  readonly session: Session;
  readonly onSignOut: () => void;
  readonly signingOut: boolean;
}

/** The avatar in the header: account links and sign out. The colour palette is under Preferences. */
export function UserMenu({ session, onSignOut, signingOut }: UserMenuProps): ReactElement {
  const { t } = useTranslation();
  return (
    // Not modal: a modal menu aria-hides the page around it while its links stay focusable (axe aria-hidden-focus).
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={t('nav.account')}
        className="inline-flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <Avatar>
          <AvatarFallback className="bg-secondary font-medium text-secondary-foreground">
            {initials(session.user.name)}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-small text-foreground">{session.user.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings/preferences">
            <IconAdjustmentsHorizontal aria-hidden />
            {t('nav.preferences')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/collections">
            <IconFolders aria-hidden />
            {t('nav.collections')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/settings/organisation">
            <IconTags aria-hidden />
            {t('nav.organisation')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/convert">
            <IconScale aria-hidden />
            {t('nav.converter')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/offline">
            <IconCloudDownload aria-hidden />
            {t('offline.menu')}
          </Link>
        </DropdownMenuItem>
        {isAdmin(session) ? (
          <DropdownMenuItem asChild>
            <Link to="/admin/instance">
              <IconShield aria-hidden />
              {t('nav.admin')}
            </Link>
          </DropdownMenuItem>
        ) : null}
        {isAdmin(session) ? (
          <DropdownMenuItem asChild>
            <Link to="/admin/moderation">
              <IconFlag aria-hidden />
              {t('nav.moderation')}
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={signingOut} onSelect={onSignOut}>
          <IconLogout aria-hidden className="rtl:-scale-x-100" />
          {t('auth.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
