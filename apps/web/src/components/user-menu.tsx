import { IconHome, IconLogout, IconShield, IconUser } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Session } from '@/api';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserAvatar } from '@/components/user-avatar';
import { isAdmin } from '@/hooks';

interface UserMenuProps {
  readonly session: Session;
  readonly onSignOut: () => void;
  readonly signingOut: boolean;
}

/** The avatar in the header: account links and sign out. Preferences are tabs beside the profile. */
export function UserMenu({ session, onSignOut, signingOut }: UserMenuProps): ReactElement {
  const { t } = useTranslation();
  return (
    // Not modal: a modal menu aria-hides the page around it while its links stay focusable (axe aria-hidden-focus).
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={t('nav.account')}
        className="inline-flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <UserAvatar name={session.user.name} image={session.user.image} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-small text-foreground">{session.user.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings/profile">
            <IconUser aria-hidden />
            {t('nav.profile')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/households">
            <IconHome aria-hidden />
            {t('nav.households')}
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
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={signingOut} onSelect={onSignOut}>
          <IconLogout aria-hidden className="rtl:-scale-x-100" />
          {t('auth.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
