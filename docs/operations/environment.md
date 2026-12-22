---
summary: How environment values are declared, resolved from 1Password and delivered, and the console settings the repo cannot show.
read_when:
  - adding, renaming, rotating or removing an environment variable
  - giving a script, workflow or service a credential
  - a value resolves empty, a deploy refuses to run, or `env:contract` fails
  - changing Google, GitHub App, Cloudflare Access or Skool sign-in setup
---

# Environment and secrets

[`.env.schema`](../../.env.schema) is the whole contract: names, types, sensitivity and the 1Password
item each value comes from. Varlock is the only loader.

**Never add a `.env`.** Varlock loads it above the schema and reads any `$` in it as an expression.
Deploy refuses to run when one exists.

## Lifecycles

`VARLOCK_ENV` picks one, and any other value is an error.

| Lifecycle | Reads | Used by |
| --- | --- | --- |
| `development` | `Development` vault | dev stack, cloud agents, operators |
| `production` | `Production` vault | the Mac mini deploy job only |
| `test` | fake literals in the schema | every test lane, fully offline |

Release signing reads the `Tooling` vault. Install and release credentials resolve only behind
`HAUS_RESOLVE_INSTALL_TOKENS` and `HAUS_RESOLVE_RELEASE_TOKENS`, so builds, tests and the Server never
contact 1Password.

## Changing a value

- **Add**: put it in `.env.schema` with `@sensitive` or `@public` and a value for every lifecycle,
  including a fake one for `test`. Then run `bun run env:check` and `bun run env:contract`.
- **Per-worktree values** (ports, state folders) resolve to `undefined` in development, never `""`. The
  Server treats an empty string as set.
- **Rotate**: issue the new one at the provider, update the 1Password item, redeploy, verify, then
  revoke the old one. No repo change.
- **`HAUS_MCP_ALLOW_PRIVATE_NETWORKS`** turns off the SSRF guard. It must never become an App or
  database setting, because a workspace admin could then turn it on.

## How production gets them

The deploy job renders `config/server.env` from its own checkout's schema, and the Server reads that
file directly. The running Server never calls Varlock: at boot it would resolve the development
lifecycle. The migration credential goes to the deploy job and never to the Server.

GitHub secrets are only bootstraps: deploy and release identities in the main-only `production`
Environment, and a CI identity that can read install keys. `env:contract` rejects anything else.

## Set outside the repo

- **Google (Gmail and Calendar)**: a separate Web OAuth client per environment, with the Gmail, Gmail
  MCP, Calendar and Calendar MCP APIs enabled and `<origin>/mcp/oauth/callback` as a redirect URI.
- **GitHub Apps**: `haus-chat` is production and the private `haus-chat-dev` is development. Keep
  expiring user tokens on, and "Request user authorization during installation" off: GitHub would send
  the code without our redirect URI or PKCE. Secrets, Workflows, Administration and Secret scanning
  permissions are left out on purpose. Adding any permission makes every installation accept again.
- **Cloudflare Access** covers only `/auth/complete` and `/auth/session` on `haus.chat`, with Google
  identity limited to approved accounts and public signup off. Every other route relies on Haus's own
  checks.
- **TypeSafe**: the production item is a copy of the development key, so they share quota and
  revocation.
- **Skool**: sign-in happens in the desktop App (Settings → Connections). Sessions expire and need
  another desktop sign-in. Email and password is the only method verified. Sessions live in
  `HAUS_ATTACHMENT_ROOT/.hosted-mcp/skool/accounts`, which is not backed up.
- **MerchBase**: disconnecting it to move to a new authorization server clears its Agent grants. Write
  them down first.
