# Security policy

## Supported versions

Tanoor has no releases yet. Security fixes go into `main`.

| Version | Supported |
| --- | --- |
| `main` | Yes |

## Reporting a vulnerability

**Please don't open a public issue, discussion or pull request for a security problem.**

Report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. If that button isn't there, or you have no GitHub account, email **arsamsarabi@me.com** instead.

Include:

- What the problem is and what an attacker could do with it
- The version you tested (the `version` from `/api/health`), or the commit if you built it yourself (`git rev-parse --short HEAD`)
- How the instance was set up, if it matters: behind a reverse proxy or not, and any non-default settings
- Steps to reproduce, or a proof of concept

## What to expect

- An acknowledgment within a few days.
- Updates while the report is triaged and, if needed, fixed.
- Once a fix is on `main`, a GitHub security advisory describing it, with credit to you if you'd like.

If the report isn't accepted (it doesn't reproduce, or it describes documented behaviour), you'll get the reason.

## Scope

In scope:

- Reading or changing data without the access to do so, once accounts exist
- Cross-site scripting or request forgery
- Injection into SQL
- Static file serving that exposes files outside the built web app
- Problems in the Dockerfile, Compose files or CI workflows that would compromise people who build and run Tanoor

Out of scope (report these as normal bugs):

- Setups that go against the [self-hosting docs](../docs/self-hosting/quick-start.md), such as a weak `POSTGRES_PASSWORD` or a published Postgres port
- Attacks that need an already compromised host, browser or account
- Denial of service through request volume alone
