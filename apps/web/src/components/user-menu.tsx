import {
  IconAdjustmentsHorizontal,
  IconDeviceDesktop,
  IconLogout,
  IconMoon,
  IconShield,
  IconSun,
} from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';
import { type ReactElement, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Session } from '@/api';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { isAdmin } from '@/hooks';
import { getPalettePreference, setPalettePreference } from '@/lib/palette';
import { type PalettePreference, parsePalettePreference } from '@/services/palettes';

const PALETTE_CHOICES: readonly PalettePreference[] = ['system', 'dusk-light', 'dusk-dark'];
const PALETTE_ICONS: Record<PalettePreference, typeof IconSun> = {
  system: IconDeviceDesktop,
  'dusk-light': IconSun,
  'dusk-dark': IconMoon,
};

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

/** The avatar in the header: account links, the colour palette and sign out. */
export function UserMenu({ session, onSignOut, signingOut }: UserMenuProps): ReactElement {
  const { t } = useTranslation();
  const [palette, setPalette] = useState(getPalettePreference);
  const appearanceId = useId();
  const choosePalette = (value: string): void => {
    const preference = parsePalettePreference(value);
    setPalettePreference(preference);
    setPalette(preference);
  };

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
        {isAdmin(session) ? (
          <DropdownMenuItem asChild>
            <Link to="/admin/instance">
              <IconShield aria-hidden />
              {t('nav.admin')}
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuLabel id={appearanceId}>{t('nav.appearance')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup aria-labelledby={appearanceId} value={palette} onValueChange={choosePalette}>
          {PALETTE_CHOICES.map((choice) => {
            const Icon = PALETTE_ICONS[choice];
            return (
              <DropdownMenuRadioItem key={choice} value={choice}>
                <Icon aria-hidden />
                {t(`nav.palette.${choice}`)}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={signingOut} onSelect={onSignOut}>
          <IconLogout aria-hidden className="rtl:-scale-x-100" />
          {t('auth.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
