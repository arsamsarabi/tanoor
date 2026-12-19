# Tanoor API

Read your recipes from a script or an AI assistant with a personal API token. This guide covers what a token can do today. Scopes do not imply each other: a token with a write scope cannot read unless it also holds the matching read scope.

The machine-readable description is at `GET /api/openapi-tokens.json` on your instance. It needs no sign-in, carries an `ETag`, and lists only what a token may call, each operation with the scope it needs. (Operators: `TANOOR_API_TOKENS=false` turns the document off, and it answers `404`.)

## Make a token

In the app: **Preferences → Data → API tokens**. Name it, pick its scopes and when it expires. The secret starts with `tnr_` and is shown once; Tanoor keeps only a hash. Lost it? Revoke and make a new one. A cook can hold 20 live tokens. See [API tokens](../self-hosting/environment.md#api-tokens) for the operator side.

## Send it

```sh
curl -H "Authorization: Bearer tnr_..." https://recipes.example.com/api/recipes
```

A token sees what its owner would see in the app: a Private recipe is a `404` to anyone else's token. Serve Tanoor over HTTPS, since the token travels with every request.

## Scopes

| Scope | Status | Lets a token |
| --- | --- | --- |
| `recipes:read` | Available | Read recipes, search, Explore, family trees, comments and ratings, and recipe photos |
| `recipes:write` | Available | Create and change recipes, remix, set visibility, comment, vote and rate, and upload photos |
| `library:read` | Available | Read collections, labels, tags, favourites and cooking notes |
| `library:write` | Available | Change collections, labels, tags, favourites and cooking notes |
| `planner:read` | Available | Read the meal plan and shopping lists |
| `planner:write` | Available | Change the meal plan, shopping lists and the pantry |
| `profile:read` | Available | Read the owner's own profile and preferences (never email or sessions) |

Every other route (account, tokens, backups, admin, households, calendar) is closed to tokens. The operations each available scope opens are in the OpenAPI document (`x-required-scope`), which is generated from the same list the server enforces.

## Limits and headers

Each token may make 120 requests a minute and 5,000 a UTC day by default (operators change this). Responses carry:

- `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` (seconds) for the tighter of the two windows.
- `Retry-After` (seconds) on a `429`.

Back off for `Retry-After` seconds when you get a `429`. Many wrong secrets from one address in a minute also get a `429`.

## Errors

Every error is JSON: `{ "error": "message" }`.

| Status | Meaning |
| --- | --- |
| `400` | The request is invalid (message says why) |
| `401` | The token is unknown, revoked, expired, or its owner is banned |
| `403` | The token lacks the scope, or the route is closed to tokens |
| `404` | Not found, or not visible to the token's owner |
| `429` | Over a limit; see `Retry-After` |

## Pagination

List routes (`/api/recipes`, `/api/explore`, `/api/profiles/{handle}/recipes`) take `limit` and `offset` and answer `{ "items": [...], "nextOffset": number | null }`. Ask again with `offset=nextOffset` until it is `null`. `limit` has a per-route maximum, shown in the document.

## Examples

Search your recipes:

```sh
curl -H "Authorization: Bearer $TANOOR_TOKEN" "https://recipes.example.com/api/recipes?q=lentil&limit=10"
```

Get one recipe:

```js
const res = await fetch(`https://recipes.example.com/api/recipes/${id}`, {
  headers: { Authorization: `Bearer ${process.env.TANOOR_TOKEN}` },
});
if (!res.ok) throw new Error((await res.json()).error);
const recipe = await res.json();
```

Explore public recipes, newest first by default:

```js
const page = await (
  await fetch('https://recipes.example.com/api/explore?q=soup&maxMinutes=30', {
    headers: { Authorization: `Bearer ${process.env.TANOOR_TOKEN}` },
  })
).json();
```

Make a cookbook PDF (needs `recipes:read`; leave out `recipe` and `collection` for your whole library):

```sh
curl -H "Authorization: Bearer $TANOOR_TOKEN" -o cookbook.pdf \
  "https://recipes.example.com/api/me/cookbook?recipe=$ID1&recipe=$ID2&title=Winter&size=A4"
```

`recipe` (repeat it, up to 100) or `collection` pick the recipes; `title`, `photos=false`, `notes=false` and `size=A4|LETTER` shape the book. Only recipes the token's owner may read go in: an unreadable or unknown id is left out, and when none is left the answer is `404`. More than 100 recipes is `400`. At most 10 cookbooks a minute per person and 2 being made at once on the server (`429` otherwise). The PDF has a cover, contents, one recipe per page with its cover photo, and page numbers. The font covers Latin letters (including accents) only; other scripts print as `?`.

## Versioning and deprecation

The document's `info.version` is the API version, separate from Tanoor's own. It follows semantic versioning:

- **Minor**: an operation, a scope or an optional field is added. Safe for clients that ignore what they do not know.
- **Patch**: the description changes, the behaviour does not.
- **Major**: something is removed or changes meaning.

Every change is named in the [changelog](../CHANGELOG.md). A removal is announced there first and kept for at least one release before it goes; clients should ignore fields they do not recognise.

## What comes next

All seven scopes can be granted. Deleting a recipe, imports (including AI import, which spends the operator's key), reports, follows and blocks, account data and every admin route stay closed to tokens. Over MCP, an AI assistant gets tools for every scope the token holds, reading and writing recipes, the library, the meal plan and shopping lists (no photo upload). See [MCP](../self-hosting/environment.md#mcp).
