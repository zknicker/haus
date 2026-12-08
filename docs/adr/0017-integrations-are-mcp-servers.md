---
status: accepted
summary: External services reach Agents as Server-owned remote MCP connections, granted per Project. The Server is the MCP client and credential broker; Agents reach the tools through one fixed `execute` tool. Plugins, local MCP, and stdio transport are retired.
read_when:
  - changing MCP connections, OAuth, discovery, or connection grants
  - deciding whether a capability is an MCP connection, host tool, skill, or model capability
  - adding an external service integration
---

# ADR 0017: Integrations Are MCP Servers

## Context

Haus had a plugin framework: manifest-declared bundles of services, settings, secrets, and
widgets, wired into the runtime by hand. Every service needed Haus product code. MCP is the
standard way to give agents tools from other services.

## Decision

External integrations are standard remote HTTP MCP servers. The plugin product, local MCP
processes, and stdio transport are retired.

Haus Server is the MCP client and credential broker, on the official MCP TypeScript SDK:

- It stores connection configuration and secrets, and owns OAuth (discovery, PKCE, dynamic client
  registration, refresh, and authorization-server trust). A cross-origin authorization server
  needs explicit operator confirmation, and credential-bearing endpoints need HTTPS.
- It keeps each connection's tool inventory current, independent of Agent activity.
- A grant is per Project and connection. It enables every current and future tool on that
  connection for every Captain and Task in the Project
  ([specs/mcp.md](../../specs/mcp.md#agent-access)). The Server rechecks the grant at call time.
- Credentials never enter prompts, tool arguments, audit records, the runner, or a Computer.
- Agents reach every connection through one fixed `execute` tool. Changing grants never changes
  the harness tool catalog.

Each connection is one account; the same server may have several. Presets (GitHub, Google
Calendar, MerchBase, and others) fix the endpoint and auth defaults. Hosted presets run inside
the Server ([ADR 0042](0042-server-owns-hosted-mcp-processes.md)). GitHub is also a built-in
connection ([ADR 0045](0045-github-is-a-built-in-connection.md)).

Browser and desktop tools are machine tools, skills are instruction packages, and model-native
abilities are model configuration. None of them is an MCP connection.

## Consequences

- Service logic and schemas live with the MCP server, not in Haus.
- An unavailable connection does not keep an Agent from starting.
- OAuth interoperability depends on upstream standards support. Google and GitHub need Server
  client credentials; servers with dynamic registration need none.
