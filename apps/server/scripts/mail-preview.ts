// Dev only: writes every mail as an .html file (and its text twin) to apps/server/.mail-preview/. Sends nothing.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { accountEmail, householdInviteEmail } from '@/email';

const dir = join(import.meta.dir, '..', '.mail-preview');
const ctx = { instanceName: 'Nana’s Kitchen', appUrl: 'https://recipes.example.com' };
const url = 'https://recipes.example.com/api/auth/verify-email?token=example&callbackURL=%2Fverify-email';
const user = { name: 'Ada Lovelace', email: 'ada@example.com' };
const mails = {
  'confirm-email': accountEmail('verify', user, url, ctx),
  'reset-password': accountEmail('reset', user, url, ctx),
  'household-invite': householdInviteEmail(
    {
      to: 'bo@example.com',
      household: 'Home',
      inviter: 'Ada',
      url: 'https://recipes.example.com/households/join?code=ABCD-1234',
      code: 'ABCD-1234',
    },
    ctx,
  ),
};
mkdirSync(dir, { recursive: true });
for (const [name, m] of Object.entries(mails)) {
  writeFileSync(join(dir, `${name}.html`), m.html);
  writeFileSync(join(dir, `${name}.txt`), `Subject: ${m.subject}\n\n${m.text}`);
  process.stdout.write(`${join(dir, `${name}.html`)}\n`);
}
