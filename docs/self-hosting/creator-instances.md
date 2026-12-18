# Running an instance for creators

For an operator whose Tanoor will host cooks who publish: chefs, food writers, a community where people share on purpose. Tanoor stays one instance with one admin. There are no follows, comments or feeds, so what you are guarding against is spam, copied content and a public face you did not choose.

## Start closed, then open on purpose

1. Choose **Private community** at setup (or **Invite only** under Admin, People). Invite the cooks you know. Each invite link works once and expires after 7 days.
2. Let them make their public pages (Settings → Profile) and publish recipes. See [public pages](./email-and-accounts.md#public-pages).
3. Open registration only when you accept the risk below. If you do, set up the Cloudflare Turnstile check on sign-up first (see [environment variables](./environment.md): `TANOOR_TURNSTILE_SITE_KEY` and `TANOOR_TURNSTILE_SECRET_KEY`).

Staying invite only is the safe default for a creator instance. Open registration is the **Public community** preset: anyone can sign up, and Explore without signing in is on.

## What becomes public

| Setting | Who sees what |
| --- | --- |
| Recipe set to **Public** | Anyone with the link, and listed in Explore. |
| Recipe set to **Unlisted** | Anyone with the link, listed nowhere, asks search engines not to index it. |
| Public page switched on | Name, photo, bio and Public recipes at `/u/<address>`. Visitors who aren't signed in can open it only while **Explore without signing in** is on. |
| Link preview | Public and Unlisted recipes, and public pages, carry title, description and photo for chat and social sites. Set `TANOOR_URL` to your public address, or previews point at the wrong host. |

Nothing else about a cook is public: never their email address, and never Private recipes.

## Following and Followers recipes

With **Let cooks follow each other** on (Admin → Settings → Community), a cook who has turned on their public page can be followed, and any recipe can be set to **Followers**: only the owner, the cooks who follow them and the households they share it with can open it. It is never in Everyone's Explore, search, a link preview or a view count; the one place it is listed is a follower's **Following** view (below).

- **Following needs no approval.** Anyone with an account who finds a cook's page can follow, so "Followers" means "any signed-in cook who chose to follow", not a vetted circle. Say so to your cooks, and use Private or a household for recipes that need a real audience limit.
- **A cook with no public page can't be followed.** Turning the page off ends every follow.
- **Blocking.** A cook can block another from their page or from their list of followers in Settings → Profile: the follow ends, and neither can follow the other. It hides nothing that is public, and the blocked cook is not told.
- **Turning the switch off** leaves the follows in place but stops them counting: a Followers recipe then opens for its owner and its household only, until you turn it back on. The switch starts on for community instances and off for a personal one. Instances upgraded from an earlier version start with it off.
- **Following view in Explore.** Explore has a **Show** choice: Everyone (Public recipes, the default), Following (Public and Followers recipes from the cooks you follow, newest first) and Hearted (Public recipes you hearted). It is saved per person. Following appears only while the switch is on, and never lists Unlisted or Private recipes, hidden recipes, or a cook either side has blocked. There is no ranking to tune: the order is newest first, and the **Popular lately** sort (hearts in the last 14 days) is available with every Show value.
- Backups carry follows and blocks; restoring a backup restores them.

## Comments and votes

With the same switch on, cooks can comment on Public, Unlisted and Followers recipes and vote on them. Private recipes take neither.

- **Who can read.** Anyone who can open the recipe, including a signed-out visitor on a Public or Unlisted one. Comments are never in link previews, search results or the page's structured data.
- **Who can write.** Signed-in cooks who can open the recipe and are not blocked by its owner (or by the author they reply to). Plain text, up to 2,000 characters, one level of replies, 10 comments a minute per cook.
- **Voting.** One up or down vote per cook on a recipe or a comment, never on your own. Pressing the same vote again takes it back. Votes are counts only: nobody sees who voted.
- **Deleting.** The comment's author, the recipe's owner and the admin can delete a comment and its replies. A cook who deletes their account takes their comments and votes with them.
- **Reports.** With the **Report button** on, any cook can report someone else's comment. Reported comments appear under **Reported comments** in the Moderation tab: **Hide** keeps it visible to its author only, **Dismiss reports** keeps it, **Remove** deletes it.
- **Blocking.** A cook's block hides the blocked person's comments from them and stops that person from commenting on the blocker's recipes. Everyone else still sees the comments.
- **Ratings.** Cooks can rate a recipe from 1 to 5 stars with optional words, once each, never their own. Any cook can report someone else's rating. Reported ratings appear under **Reported ratings** in the Moderation tab, where **Hide** leaves the rating out of the average and the list for everyone but its author.
- **Switching it off.** With the social switch off, comments and votes are hidden and can't be added; a cook can still delete their own comments. Turning it back on restores them.

## Moderation minimum

- Keep the **Report button** on. Signed-in cooks can report another person's recipe. Reports land in the **Moderation** tab under your avatar, where **Hide** removes a recipe from everyone but its owner, **Dismiss reports** keeps it and **Remove** deletes it for good.
- **Lock sign-ups** (Admin, Instance, Usage) switches registration to Only me in one click if a flood starts.
- Check Moderation on a schedule you can keep, weekly at least. An open instance with nobody reading reports is the failure to avoid.
- Take a backup before you open registration, and keep taking them: [From zero to your first recipe](./thirty-minutes.md) shows how.

## Things to decide before you go public

- **Who may sign up.** Invite only until you have read the points above and accept them.
- **Addresses.** Cooks choose their own `/u/<address>`. A short list of words such as `admin` is reserved. Addresses are unique across the instance; you can't rename someone else's, so ask them to change it.
- **Your own name.** The admin account can't be deleted and its name shows on its recipes like anyone's. Use an account name you are happy to show.
- **Deleting accounts.** A cook can delete their own account under Settings → Profile. Their recipes, photos and page go with it; backups are not edited. See [deleting an account](./email-and-accounts.md#deleting-an-account).
