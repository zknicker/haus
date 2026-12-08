---
summary: Built-in GitHub connection contract. The Haus GitHub App and its permissions, sign-in and token refresh, installation binding and owner authority, repository access, lifecycle reconciliation, removal, Agent identity as the App bot, Agent git on a Computer, repo reachability, and environment.
read_when:
  - changing the GitHub connection, its sign-in, installations, permissions, or repository access
  - changing GitHub App credentials, environment items, or token handling
  - changing how an Agent's git on a Computer pushes, its credential helper, or its commit identity
---

# GitHub App connection

GitHub is the first built-in connection
([ADR 0045](../docs/adr/0045-github-is-a-built-in-connection.md)). It keeps the MCP connection
model from [MCP connections](mcp.md) for GitHub's hosted MCP and adds installations and the
`github` Trigger kind ([GitHub Triggers](github-triggers.md)). Haus adds no GitHub tools of its own.

## The App

Haus registers one GitHub App per lifecycle: **Haus Chat** (`haus-chat`) for production, installable
by any account, and **Haus Chat Dev** (`haus-chat-dev`, private) for development.

- "Expire user authorization tokens" is on. "Request user authorization during installation" is
  off, because GitHub then sends the code without Haus's `redirect_uri` or PKCE.
- Production's webhook is `https://haus.chat/api/github/webhook`. The dev App's webhook is
  `https://haus.chat/api/github/sink`, which answers `204` and reads nothing, so GitHub records
  deliveries that development stacks pull
  ([GitHub Triggers](github-triggers.md#recovery-and-the-development-pull)). No public relay carries
  Haus deliveries.
- **Permissions** are minimal for the hosted MCP toolsets and the Trigger events: Metadata,
  Contents, Issues, Pull requests, and Actions read and write; Checks, Commit statuses,
  Deployments, Code scanning alerts, Dependabot alerts, and Organization members read. Not
  requested: secrets, Workflows, Administration, Webhooks, and Secret scanning alerts (they carry
  plaintext secrets). Adding a permission later makes every installation accept it
  ([failure modes](github-triggers.md#failure-modes)).

## Sign-in

The `github` preset is an OAuth MCP connection to `https://api.githubcopilot.com/mcp/`, using the
App's client id and secret with PKCE and Server-held state. The callback forwards GitHub's RFC 9207
`iss`, validated against the discovered issuer. GitHub Apps ignore `scope`, so Haus strips it from
the authorization URL.

- The preset sends `X-MCP-Toolsets: default,actions,code_security,dependabot`.
  `secret_protection` is excluded because its alerts carry secret values, and `notifications`
  because that API accepts only classic tokens.
- Server-side reads use the stored user token and refresh it once on a 401. GitHub rotates the
  refresh token on every use, so both the MCP provider and Server reads re-read stored tokens, and
  concurrent refreshes of one connection share one exchange. A new pair is stored only while the
  stored refresh token is still the one exchanged.
- Signing in again keeps the connection's Project grants. Disconnect deletes grants. A connection
  whose tokens were discarded after a rejected refresh is `connected: false`, and its Triggers
  report `sign_in_required`.

## Installations

A GitHub installation is one App installation (an org or user account) bound to one Haus Server
through one GitHub connection. Removed installations are tombstones that keep dependent Triggers
explainable and are never revived by a different installation id. Agents reach GitHub's MCP tools
only through their Project's grant of the connection; git through the App needs no grant
([ADR 0060](../docs/adr/0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md)).

### Binding

Binding needs authority on both sides: a Server Owner or Admin, and the connection user's ownership
of the installation's account, proven with the user token.

- **Organization:** the user's org membership is `active` with role `admin`.
- **User account:** the installation's account id equals the connection user's id.

Seeing an installation in `GET /user/installations` is not authority. Account facts come from
`GET /app/installations/{id}` with the App JWT, never from a redirect, because a setup redirect's
`installation_id` can be spoofed.

1. **Install on GitHub.** `github.startInstall` stores single-use state for 15 minutes, bound to
   the Server, connection, and user, in Server memory. `GET /github/setup` consumes it atomically,
   rechecks the role and owner, binds, and redirects with the outcome. Missing, expired, or used
   state binds nothing. A member's install request binds nothing. An update redirect carries no
   state and only prompts reconciliation, at most once a minute per installation.
2. **Bind an existing installation.** `github.installCandidates` lists unbound installations that
   pass the owner check, and `github.bindInstallation` reruns it. This is the development and
   recovery path.

An installation bound to another Server or connection answers
`CONFLICT github_installation_already_bound` without naming that Server.

### Repository access

A connection's Triggers see only repositories its user can access within the installation. The
Server caches that list per installation and refreshes it at bind, at sign-in, on
`installation_repositories` deliveries, and hourly. A transient failure keeps the cache. A cache
older than 24 hours, or a disconnected connection, puts dependent Triggers into
`sign_in_required`. A refused sign-in clears the cache and enters `sign_in_required` in one
transaction, so deliveries stop routing on access the user may have lost. Trigger creation and
every delivery check the cache ([matching](github-triggers.md#events)).

### Lifecycle reconciliation

Lifecycle deliveries and the hourly sweep are signals, not truth, and may arrive out of order.
`reconcileGithubInstallation` fetches the installation with the App JWT:

| Answer | Effect |
| --- | --- |
| `200`, no `suspended_at` | `active`; refresh selection, permissions, events, and repository access |
| `200` with `suspended_at` | `suspended` |
| `404` | `removed` |
| `429`, `5xx`, rate-limited `403`, network error | No change; retry with backoff |

Every status change and its Trigger problems commit in one transaction. Trigger problems are
derived in one place, most fundamental cause first, wherever installation state changes.

### Removal and deletion

Unbinding, deleting the GitHub connection, and reconciling to `removed` share one transaction:
mark each dependent armed Trigger `installation_removed`, queue one problem notice per Trigger,
tombstone the installation, and only then delete the connection. Notices dispatch after commit.
Disconnect keeps installations; its grant deletion leaves Triggers `agent_access_revoked` at their
next match.

## Tokens

| Token | Lifetime | Held |
| --- | --- | --- |
| User access | 8 hours | `mcp_secrets` |
| User refresh | 6 months; expiry means sign in again | `mcp_secrets` |
| App JWT | Under 10 minutes | Server memory |
| Installation | 1 hour | Server memory |
| Scoped installation | 1 hour | Server memory, and git's stdin pipe on the Computer |

The App JWT and private key never leave Server memory or `server.env`. Installation tokens are
cached per installation and replaced five minutes before expiry.

## Agent identity

Agents share one GitHub identity, the Haus App bot.

- A `tools/call` whose `owner` matches a live installation on the connection goes out with that
  installation's token, so GitHub attributes it to the bot.
- A call whose `owner` has no installation is refused with a tool error naming the owner, and
  nothing reaches GitHub. An Agent never writes as the signed-in person.
- **The exception.** Discovery and ownerless reads (`get_*`, `list_*`, `search_*` with no owner)
  use the user token, because no installation answers for them and they change nothing. Any other
  ownerless call is refused, and so is a call whose arguments do not parse.
- A call with a matching installation never falls back to the user token. A failed mint fails the
  call; a 401 mints once more and retries.
- Because the bot is shared, every GitHub tool that writes text people read gets a
  `Posted by <Agent> via Haus` line, never twice on an edit.

## Git on a Computer

An Agent commits, pushes, and opens pull requests itself, as the bot
([ADR 0060](../docs/adr/0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md)).

- **The helper.** Every Agent command's environment resets git's credential helper, dropping any
  inherited one, and sets it to `haus-computer __git-credential`. SSH GitHub URLs are rewritten to
  HTTPS. The machine's own GitHub login, keychain, and SSH keys are never used.
- **The token.** Git asks only after a 401. The helper asks the Server, which mints an installation
  token scoped to that one repository with `contents: write` for an open Agent invocation on that
  Computer, or `contents: read` for the Computer's own cleanup fetch. The token goes to git's stdin
  only, never the environment, command line, tool result, or log.
- **Which installation.** A repo `owner/name` maps to the one active installation whose account is
  `owner`.
- **Refusals.** The helper prints the refusal after `haus: ` and answers `quit=1`. The Server
  refuses when the App cannot reach the repo, when the repo is not on the Server's list
  (`repo_not_on_server`), when the Agent may not use the Computer, and when the invocation is
  closed. GitHub refuses pushes that change `.github/workflows/`, because the App lacks Workflows.
- **Identity.** Every Agent command sets the bot as git author and committer. Until the bot is
  known, the name is empty, so git refuses the commit rather than committing as a folder's own
  `user.name`. Each commit carries a `Co-authored-by:` trailer per person whose message the turn
  answers, printed by `haus repo co-author`.
- **Trust boundary.** Agent commands run as the machine user, so an Agent can run the helper
  itself while its command is open. The token reaches one listed repo for at most an hour.

### Repo access

`repo.list` reports, per repo on the Server's list, the Devices that hold it and whether the App
reaches it, decided the way a push is:

| Status | When |
| --- | --- |
| `ready` | The owner's live installation selects all repositories, or GitHub mints a read token for the repo |
| `app-needs-access` | No live installation, a suspended one, or a refused token |
| `github-not-connected` | No GitHub connection or no App configured |
| `github-unavailable` | GitHub did not answer |

`ready` can lag a revoked selection by up to an hour because tokens are cached. `app-needs-access`
is never cached, so Recheck answers at once. `repo.add` accepts a repo only when the owner's
installation token reads it, and `repo.reachable` lists what live installations reach for the
picker. Haus → GitHub is the one settings home for installations and the Server's repo list, and
never says "installation": the UI calls one an organization.

## Secrets stay out of Agent text

Actions secret management is cut: a secret value would pass through tool arguments, `execute`
code, and execution journals, which breaks ADR 0017's custody rule. A later secret flow needs a
human-facing path that hands Agents an opaque reference. Agents never post secrets in chats.
`mcp_secrets` stores the user token pair in a Server-only table; encryption at rest is a separate
decision.

## Environment

One 1Password item per lifecycle, `GitHub App - Haus`, supplies the `HAUS_GITHUB_APP_*` variables
declared in `.env.schema` and parsed in `apps/server/src/config/env.ts`. Each is optional: without
them the GitHub connection reports unavailable and the webhook answers `503`.

## Not built

A Server-owned GitHub pull-request snapshot resolver. When built, it reads through this connection
and adds no connection kind. An installation shared by two Haus Servers is refused, not fanned out.
