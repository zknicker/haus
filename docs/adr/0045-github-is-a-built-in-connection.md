---
summary: One Haus-registered GitHub App per lifecycle makes GitHub the first built-in connection. Owner-proven installations bind to a Server, GitHub's hosted MCP is the only tool surface, and one app webhook feeds a `github` Trigger kind. Settings live at Haus → GitHub.
read_when:
  - changing the GitHub connection, its sign-in, installation, permissions, or tools
  - changing `github` Triggers, the GitHub webhook endpoint, or GitHub event routing
  - deciding whether a new service integration is a built-in connection, a custom MCP connection, or a webhook Trigger
status: accepted
---

# ADR 0045: GitHub Is a Built-in Connection

## Context

GitHub used to be an MCP connection signed in through a Haus OAuth App. That gave Agents tools and
nothing else. Agents waiting on CI or a review had to mint a generic webhook secret and get it into
GitHub; one Agent pasted that secret into a chat. An OAuth App acts only as a user, has no
installation, receives no app-level webhooks, and uses broad scopes. A GitHub App has fine-grained
permissions, per-org installations, expiring user tokens, and one webhook for every installation.

## Decision

- **GitHub is a built-in connection:** Haus owns the relationship and integrates beyond MCP tools.
  Custom MCP connections stay tools-only, and the generic `webhook` Trigger stays for everything
  else. Settings live at Haus → GitHub.
- **Install, not just sign-in.** Signing in yields a GitHub App user token. Binding attaches an
  installation to one Haus Server and needs authority on both sides: a Server Owner or Admin, and
  the GitHub user's ownership of the installation's account. Seeing an installation is not
  authority.
- **Tools stay GitHub's hosted MCP.** Haus adds no GitHub tools. Actions secret management is cut
  because a secret literal would pass through tool arguments and journals
  ([ADR 0017](0017-integrations-are-mcp-servers.md)). A tool call naming an `owner` with a bound
  installation runs as the App bot, not the human.
- **Events become Triggers.** One public endpoint receives the App's webhooks, verifies one HMAC
  secret, dedupes on the delivery id, routes by installation to the owning Server, and fires
  `github` Triggers ([ADR 0027](0027-triggers-are-the-inbound-stimulus-primitive.md)). A `github`
  Trigger is configured from pickers, has no URL or secret, and sees only repositories its
  connection can access. For this kind only, the Server parses the delivery against a closed,
  typed event allowlist and stores a trimmed projection. Another provider needs a new ADR.
- GitHub-specific Server code lives in `apps/server/src/github/`.

## Consequences

- GitHub does not retry failed deliveries. The Server recovers unfinished deliveries from the
  App's delivery log since a persisted watermark and raises an operator-visible gap past GitHub's
  three-day retention. Development stacks pull the same log and need no tunnel.
- Haus owns a public webhook endpoint, an App private key, and a webhook secret per lifecycle. The
  operator registers each App and stores its values in 1Password.
- A Trigger can be degraded (installation removed, repositories unavailable, permissions missing,
  sign-in required). Degraded is visible and told to the owning Agent once.
- Trigger wakes count toward the chain budget. Comment events are not offered.
- Agents never post a secret in a chat.
