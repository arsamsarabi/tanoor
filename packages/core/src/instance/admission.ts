// Who a new account becomes, or why it's turned away. The first account on an instance is its admin.
import type { Registration } from './presets';

export type Admission = { ok: true; role: 'admin' | 'user' } | { ok: false; reason: 'closed' | 'invite_required' };

export function admitSignUp(input: {
  /** Accounts that exist already. */
  users: number;
  registration: Registration;
  /** False for accounts the admin creates, which skip the policy. */
  selfSignUp: boolean;
  /** The sign-up carries an invite that is still valid. */
  hasInvite: boolean;
}): Admission {
  if (input.users === 0) return { ok: true, role: 'admin' };
  if (!input.selfSignUp) return { ok: true, role: 'user' };
  switch (input.registration) {
    case 'open':
      return { ok: true, role: 'user' };
    case 'invite_only':
      return input.hasInvite ? { ok: true, role: 'user' } : { ok: false, reason: 'invite_required' };
    case 'single_user':
      return { ok: false, reason: 'closed' };
  }
}
