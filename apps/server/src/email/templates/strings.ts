// Every word of the mail Tanoor sends, in one typed English table. Values are plain text: the layout escapes them.
// A later translation step swaps this table (and the `lang` in the layout), nothing else.
export const LANG = 'en';

export const strings = {
  verify: {
    subject: (instance: string): string => `Confirm your email for ${instance}`,
    preheader: 'One tap to finish setting up your account.',
    heading: 'Confirm your email',
    hello: (name: string): string => `Hi ${name},`,
    body: (instance: string): string =>
      `Welcome to ${instance}. Confirm this address and your account is ready to use.`,
    button: 'Confirm email',
    expiry: 'This link works for 1 hour.',
  },
  reset: {
    subject: (instance: string): string => `Reset your ${instance} password`,
    preheader: 'Choose a new password. The link works for 1 hour.',
    heading: 'Choose a new password',
    hello: (name: string): string => `Hi ${name},`,
    body: (instance: string): string => `Someone asked to reset the password for your ${instance} account.`,
    button: 'Choose a new password',
    expiry: 'This link works for 1 hour. If you did not ask, your password stays the same. Nothing else to do.',
  },
  householdInvite: {
    subject: (household: string, instance: string): string => `Join “${household}” on ${instance}`,
    preheader: (inviter: string): string => `${inviter} invited you to cook together.`,
    heading: 'You are invited to a household',
    body: (inviter: string, household: string, instance: string): string =>
      `${inviter} invited you to the household “${household}” on ${instance}.`,
    button: 'Join the household',
    code: (code: string): string => `Or enter this code under Households: ${code}`,
    expiry: 'The link and the code work once and expire in 7 days.',
  },
  pantryDigest: {
    subject: (n: number, instance: string): string =>
      `${n === 1 ? '1 pantry item is' : `${n} pantry items are`} about to expire on ${instance}`,
    preheader: 'Use them up before they go to waste.',
    heading: 'Expiring in your pantry',
    hello: (name: string): string => `Hi ${name},`,
    body: 'These pantry items reach their date soon:',
    line: (name: string, when: string, place: string | null, owner: string | null): string =>
      `${name}: ${when}${place ? `, ${place}` : ''}${owner ? ` (${owner}'s pantry)` : ''}`,
    today: 'today',
    tomorrow: 'tomorrow',
    inDays: (n: number): string => `in ${n} days`,
    more: (n: number): string => `And ${n} more.`,
    button: 'Open the pantry',
    why: 'Change or stop these mails under Settings, Pantry reminders. Each item is mentioned once.',
  },
  common: {
    linkFallback: 'If the button does not work, copy this link into your browser:',
    why: (instance: string): string =>
      `You received this because someone used this address on ${instance}. If it was not you, ignore it.`,
    openApp: (instance: string): string => `Open ${instance}`,
  },
} as const;
