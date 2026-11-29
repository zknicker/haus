---
summary: Decision to replace plugins with Server-owned remote MCP connections and connection-level Agent access.
read_when:
  - changing MCP connections, OAuth, discovery, or Agent access
  - deciding whether a capability is an MCP connection, host tool, skill, or model capability
  - adding an external service integration
---

# ADR 0017: Integrations Are MCP Servers

## Status

Accepted 2026-07-24. Amended 2026-07-28 for Server ownership. Supersedes ADR 0004. Amended by
[ADR 0045](0045-github-is-a-built-in-connection.md) (2026-10-11): GitHub becomes a built-in
connection backed by a Haus GitHub App, with installations and an app webhook; its OAuth App
client is deleted. Other presets and custom connections are unchanged.

## Decision

External service integrations are standard remote HTTP MCP servers. The plugin product,
proprietary integration framework, local MCP process, and stdio transport are retired.

Haus Server uses the official MCP TypeScript client SDK and is the MCP client and credential broker:

- Server stores connection configuration and secrets.
- Server owns OAuth, token refresh, authorization-server trust, discovery, sessions, and upstream
  invocation.
- One `(Server, Project, connection)` grant enables every current and future tool on that
  connection for every Captain and Task in the Project (amended 2026-11-29 by
  [ADR 0062](0062-tasks-are-agent-sessions-issues-are-the-backlog.md); grants were per Agent
  before). An Owner or Admin sets grants; so may an Agent they made a connection admin (amended
  2026-11-14, [specs/mcp.md](../../specs/mcp.md#agent-access)).
- Server keeps the inventory current through notifications and background reconciliation,
  independently of Agent activity. The App reads it through React Query and connection events.
- Server rechecks the grant at call time.
- Credentials never enter Agent prompts, tool arguments, audit records, or Computer.
- Computer exposes one fixed `execute` tool backed by headless Executor. Its discovery and
  invocation read safe schemas and use the scoped runner identity; changing grants never changes
  the harness catalog. See [the execution contract](../../specs/mcp.md#agent-execution).

Each connection is one account. The same MCP server or preset may have multiple connections.
Disconnect removes its active credentials, inventory, and Agent grants. Deleting also removes a
connection, including a preset account.

OAuth follows the MCP authorization standard through the official MCP client SDK. Server owns discovery, PKCE, dynamic
client registration, optional pre-registered clients, refresh tokens, and authorization-server
trust. A cross-origin authorization server requires explicit operator confirmation.
Credential-bearing endpoints require HTTPS.

GitHub, Google Calendar, MerchBase, MerchBase Atlas, MerchBase Fulfillment, RankWrangler, X, CoinGecko, and Skool are connection presets. Server owns their immutable endpoints
and auth defaults. Hosted presets use Server-owned private transport per [ADR 0042](0042-server-owns-hosted-mcp-processes.md); remote presets use the custom-connection transport.
GitHub is also a built-in connection ([ADR 0045](0045-github-is-a-built-in-connection.md)): its
tools still take the remote preset path, and Server additionally owns its GitHub App installations
and app webhook.

## Other capability kinds

- Browser and other Computer capabilities are host tools, not MCP connections.
- Skills are instruction packages assigned separately from tools.
- Model-native capabilities remain model configuration.

## Consequences

- External service logic and schemas live with the MCP server. A built-in connection's
  non-tool integration (GitHub installations and events) lives in Server under the service's name.
- Haus can connect to compatible remote HTTP MCP servers without service-specific product code.
- UI access is one Raft-style switch per Agent and connection; the discovered tool list is
  read-only.
- An unavailable MCP connection does not prevent an Agent from starting.
- OAuth interoperability depends on upstream standards support. Google and GitHub need configured
  Server client credentials (GitHub's are its GitHub App's); DCR-capable servers need no packaged
  client.
