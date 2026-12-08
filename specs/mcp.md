---
summary: MCP connections contract. Server-owned remote MCP connections, credentials and OAuth, discovery, Project grants, the runner's `execute` tool and its isolation, and agent-browser as a top-level tool. Local or stdio MCP servers are descoped.
read_when:
  - changing Connections settings or Agent tools
  - changing MCP storage, auth, client lifecycle, discovery, or invocation
  - changing `execute`, its catalog, or its limits
  - changing agent-browser for Agents, or proposing local or stdio MCP servers
---

# MCP connections

## Product model

- A connection is one remote HTTP MCP server account on one Haus Server. The Server owns its
  endpoint, credentials, OAuth state, discovered tools, client sessions, and invocation.
- Auth is none, secret headers, or MCP OAuth. Remote endpoints require HTTPS and refuse private,
  loopback, link-local, CGNAT, and unspecified addresses, checked on the literal host and every
  resolved address and re-checked on each redirect hop. `HAUS_MCP_ALLOW_PRIVATE_NETWORKS` is an
  operator-only escape for self-hosted or local Servers.
- Presets (`apps/server/src/server-mcp/presets.ts`) fix URL and auth defaults, then use
  the same storage, discovery, OAuth, grant, and invocation path as custom connections. Each preset
  has one auth kind. Bearer-token presets take the Owner's own token, stored as an
  `Authorization: Bearer` header that only `mcp.replacePresetToken` changes.
- Multiple connections may target the same server or preset. Explore lists only presets with no
  existing account.
- Branding resolves at write time, independent of account identity; reads never fetch. A failed
  artwork refresh keeps the last valid image.
- Disconnect clears identity, tokens, inventory, and grants, but keeps client registration and
  approved authorization origins. Deletion also removes secrets and grants. Disconnect and deletion
  are the only paths that remove grants: signing in again, replacing headers or a token, or
  switching upstream account keeps them. An OAuth sign-in changes nothing until its callback
  completes.
- Deleting a GitHub connection first tombstones its installations and degrades their Triggers in
  the same transaction ([removal](github-app-connection.md#removal-and-deletion)).

## Agent access

- Connections are granted to a Project, never an Agent. A grant
  (`project_mcp_connection_grants`) enables every tool the connection exposes, including later
  ones, for the Project's Captains (by `agents.home_project_id`) and every Task in it (by
  `tasks.project_id`). This is Capy's model. A retired Captain has none.
- An Owner or Admin changes grants (`project.setConnection`). An Agent changes them only when a
  person made it a connection admin (`agents.connection_admin`), through
  `haus connection --project`, and nothing else. Both paths share one grant write; Agent changes are
  logged.
- Moving a Captain or starting a Task changes its connections at its next call; nothing is copied.
- The Server rechecks the grant before every upstream call, after discovery and immediately before
  dispatch, with a 30-second deadline. It resolves invocation from upstream definitions, never
  saved display names.
- The runner receives only safe names, descriptions, and input schemas. MCP credentials and
  upstream sessions never reach the runner, a Computer, prompts, or tool arguments.
- Runner errors distinguish denied or revoked access, reauthorization needed, upstream timeout,
  and upstream unavailable.
- RankWrangler also feeds App product previews through a narrow member-authorized read that
  invokes only product `get`. It exposes no generic MCP invocation to people.

## Discovery

- The Server discovers independently of Agent activity: at startup, on change notifications, and
  in a jittered five-minute reconciliation, backing off to fifteen minutes on failure.
- A successful full discovery replaces the catalog, removals and empty lists included. A failed one
  keeps the last good catalog. Discovery caps at 1,000 tools with bounded pagination and rejects
  cursor cycles.
- Agent search reads grants and stored definitions without contacting MCP, so an outage never
  holds a turn open.

## OAuth and secrets

- MCP secrets live in a Server-only table never returned by tRPC. Public reads show header names,
  never values.
- OAuth uses protected-resource and authorization-server metadata, PKCE, refresh tokens, and DCR
  through the official MCP TypeScript SDK. The Server holds PKCE state, handles the callback, and
  refreshes tokens.
- A different authorization-server origin needs explicit operator confirmation.
- Providers without DCR (Google Calendar, GitHub) use Server environment credentials. GitHub's
  client is the Haus GitHub App ([ADR 0045](../docs/adr/0045-github-is-a-built-in-connection.md)),
  sends no scope, and refreshes expiring user tokens. GitHub is the one built-in connection
  ([GitHub App connection](github-app-connection.md)).
- `connected` means the Server holds an active identity, not upstream health. Request failures
  never disconnect or erase grants. The exception: an OAuth connection whose refresh the provider
  rejected becomes `connected: false` (Sign in required); its grants stay stored, contribute no
  tools, and apply again after sign-in.
- Clients are pooled per connection and closed on identity, credential, disconnect, or Server
  lifecycle changes.

## Agent execution

The runner registers one fixed `execute` tool in every session, including Agents with no grants
([runtime drivers](runtime-drivers.md#execute)). Headless Executor runs the Agent's JavaScript in a
disposable QuickJS child process on the runner (`packages/mcp-executor/`). Haus supplies
`tools.search`, `tools.describe`, and `tools.call`.

- Each `tools.call` is a dispatch recorded on the runner and the Server before upstream is called
  and never sent upstream twice ([runtime drivers](runtime-drivers.md#mcp-calls)).
- The harness schema and description never contain the changing connection inventory. Grants,
  revocations, new tools, and outages never change the harness catalog or reset the session.
- Search returns up to 50 matches plus the total.
- Generated JavaScript has no run credential, MCP credentials, host environment, network,
  filesystem, or persistent state.
- Limits are in `packages/mcp-executor/src/protocol.ts` and `quickjs.ts` (time, code size, message
  size, memory, dispatches, CPU). Stop kills the child and asks the Server to cancel pending
  operations; cancellation cannot undo upstream work already done, and never retires a client
  another Agent shares.
- A result with `structuredContent` reaches the Agent without its duplicate JSON text block.
  Non-text blocks and `isError` results arrive as upstream sent them.

Only people add MCP servers. An Agent's MCP access is exactly its Project's grants through
`execute`. No harness reads MCP configuration the Agent can edit: the Claude Agent SDK runs with
`strictMcpConfig`, the in-process `haus` server only, and no settings sources; Pi Durable has no
MCP client; the machine runs no harness, so `.mcp.json` there configures nothing.

## Agent browser

agent-browser is built in. It runs on the Agent's machine, or a Shared Computer named in
`computer`, against the Chrome the Computer's Browser settings select. The Agent reaches it through
the top-level `browser` tool, not `execute`.

- Input is `{ args: string[], computer?: string }`, one agent-browser command.
- Each call is one `browser` invocation ([runtime drivers](runtime-drivers.md#invocations)) with a
  60-second timeout. An offline machine answers `offline` at once.
- A Computer runs one browser command at a time across its Agents. Agents share the signed-in
  browser and keep to their own tabs.
- A screenshot or PDF is written on the machine and the result names its path.

`desktop` is the second top-level machine tool ([Computer use](computer-use.md)).

## Local MCP

Descoped ([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md)
decision 11). Haus runs no stdio or local MCP server for an Agent and the Agent cannot add one. If
they return, they follow Capy: a launch recipe in Project settings, run on the working machine as
an invocation.
