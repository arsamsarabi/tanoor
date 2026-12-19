# Email and accounts

How a new Tanoor instance gets its admin, who can sign up, and what email does.

## First run

1. Start Tanoor and open it in a browser. It asks you to create the first account.
2. Find the 4-digit setup code in the server log:

   ```sh
   docker compose -f deploy/docker/compose.yaml logs api | grep "setup code"
   ```

   The code proves you run the server. Five wrong tries replace the code with a new one, and 25 lock setup until you restart Tanoor.
3. Create the admin account, then choose what the instance is for. The choice sets starting values, and you can change each one later under Admin.

| Purpose | Registration | Explore without signing in | New recipes start as | Report button |
| --- | --- | --- | --- | --- |
| Personal | Single user (nobody else can sign up) | Off | Private | Off |
| Private community | Invite only | Off | Private | On |
| Public community | Open (anyone can sign up) | On | Private | On |

The Public community preset opens registration to anyone. Before you choose it, plan for spam and moderation. You can switch to invite-only at any time in Admin, People.

Setup ends with an optional step: an invite link (unless you chose Personal), a note if email is not set up, and a link to Backup and restore.

The admin's email address counts as confirmed, so a mail server that is not working yet cannot lock you out.

## Registration

- **Single user**: nobody can sign up once the admin exists.
- **Invite only**: a sign-up needs an invite link, made by the admin in Admin, People. Each link works once and expires after 7 days.
- **Open**: anyone can sign up.

Accounts the admin creates skip these rules.

## Email

Account emails (confirmation and password reset) need an SMTP server. Set both variables, or neither:

```sh
# Port 587, upgrade to TLS and refuse to continue without it (recommended)
TANOOR_SMTP_URL=smtp://user:pass@mail.example.com:587?requireTLS=true
# Port 465, TLS from the start
TANOOR_SMTP_URL=smtps://user:pass@mail.example.com:465
TANOOR_MAIL_FROM="Tanoor <tanoor@example.com>"
```

Use a plain `smtp://` URL without `requireTLS=true` only for a local mail catcher: it falls back to unencrypted delivery if the server does not offer TLS. URL-encode special characters in the user name or password.

Without email there is no password reset and no email confirmation, and the web app hides "Forgot password?".

### The emails Tanoor sends

Four, all built in: confirm your address, reset your password, an invitation to a household, and the pantry expiry digest. Each has a branded HTML version and a plain-text twin, shows your instance's name (set in Admin) and links back to `TANOOR_URL`. The wording and design are fixed in the code, not editable in Admin. Sender and reply address are unchanged (`TANOOR_MAIL_FROM`).

### Pantry expiry reminders

Off until a cook turns it on under **Preferences → Food → Pantry reminders** and picks how many days ahead (0 to 14; 0 is the day itself). The worker (not the API) sends it once a day at 07:00 UTC: one digest per person, naming the dated items of their own pantry and of pantries shared with them (the household read rule) that expire within their lead time. Each item and expiry date is mailed once; moving an item's date makes it eligible again. It goes only to confirmed addresses, never to banned accounts, and nothing is sent when no SMTP is set.

The worker needs the same `TANOOR_SMTP_URL` and `TANOOR_MAIL_FROM` as the API, plus `TANOOR_URL` for the link. The bundled Compose file passes them to it. If you run the worker yourself, set all three there too. "Today" is the server's UTC day. A restore from backup can mail one digest again, because the record of what was sent is not backed up.

To see them without sending anything, run `bun run mail:preview` in `apps/server`. It writes the HTML and text files to `apps/server/.mail-preview/` and prints their paths; open them in a browser.

## Email confirmation policy

- With email set up, new accounts must confirm their address before they can sign in (`TANOOR_REQUIRE_EMAIL_VERIFICATION`, on by default). Set it to `false` to turn that off.
- An account that has not confirmed its address cannot use the recipe APIs: they answer 403 "Confirm your email address first". This also covers sessions made before you switched the setting on.
- The admin's account counts as confirmed.
- Resetting a password signs that account out everywhere.

## Public pages

Each cook can switch on a public page under Settings → Profile. It lives at `/u/<address>` and shows their name, photo, bio and Public recipes. Nothing else is shown: never the email address, and never Private or Unlisted recipes.

- The page is off for every account until its owner turns it on, and they choose the address (3 to 30 lowercase letters, digits and hyphens; a few words such as `admin` are reserved). Addresses are unique across the instance.
- Visitors who aren't signed in can open a page only when **Explore without signing in** is on (see the table above). Otherwise it needs an account. Visitors are rate limited the same way as Explore.
- Shared recipes and public pages carry preview tags (title, description and photo) for chat and social sites. `TANOOR_URL` must be your public address, or the preview links point at the wrong host.
- A banned account's page disappears. Deleting an account removes its page.

## View counts

A cook sees how often their Public and Unlisted recipes were read, on the recipe page. Only the owner sees the number.

- A view is a person who kept the recipe page on screen for about 5 seconds. Crawlers, link previews and scripts don't count, because they never run the page; neither do prefetches.
- One visitor counts once a day for each recipe: a signed-in cook by account, anyone else by address. The server stores a keyed hash of the day and that value, not the address, so it can't be followed from one day to the next. Those hashes are deleted after a day and aren't in backups.
- Never counted: the owner's own visits, Private recipes shared with a household, and recipes an admin has hidden.
- No cookies, no third-party analytics. Set `TANOOR_VIEW_COUNTS=false` to stop counting; the counts kept so far stay.

Two readers behind one shared address (an office, a household network) count as one, so the number errs low.

## Deleting an account

People delete their own account under Settings → Profile, with their password. The admin can also remove an account. Either way:

- **Everything the person owns goes**: recipes (with their history), collections, shopping lists, pantry, meal plan, calendar links and app passwords, sessions, and the photo files on disk. That includes things they shared with a household: the household loses access, because the person owned them.
- **Households keep an owner.** If the person was a household's only owner, the longest-standing owner, else admin, else member, else viewer takes over as owner. A household with nobody else in it is deleted with its shared items.
- **Their sharing grants and pending household invites go with them**, so nothing they could grant outlives their account.
- **Things the household owns stay**: meal plan entries and the like keep existing, with no author shown.
- **The admin account cannot be deleted** (by itself or anyone): it runs the instance.
- **Backups are not edited.** The account still exists in backups taken before it was deleted, until those age out.
- Photo files are removed right after the account. If removal fails, the file is left on disk (a warning is logged); it is no longer served.

## Testing email

In development, the dev stack sends every email to Mailpit at <http://localhost:18025>. In automated tests, `apps/server/src/testing/fake-smtp.ts` is the SMTP server.

## Behind a reverse proxy

Set `TANOOR_TRUSTED_PROXY=true` only when your own proxy sets `X-Forwarded-For`. Sign-in rate limits are per client address, and Tanoor trusts that header only with this setting.
