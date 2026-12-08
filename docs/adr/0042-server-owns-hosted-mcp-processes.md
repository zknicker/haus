---
summary: Haus Server owns hosted MCP connectors as supervised child processes on a private Unix socket, shipped in the Server artifact, with no independent release or public endpoint.
read_when:
  - adding or changing a Server-hosted MCP connector
  - changing Server subprocess supervision or connector release packaging
status: accepted
---

# ADR 0042: Server Owns Hosted MCP Processes

## Context

Some MCP connectors, Skool first, have no vendor-hosted endpoint and need per-account sessions.
Running each as its own service would mean another release, another launchd job, and another
public endpoint to secure.

## Decision

- **A Server catalog of hosted connectors.** Each keeps its own package, runtime, process, and
  credential storage, in any language. The catalog declares its command and sanitized
  environment. Connectors ship in the Server artifact and start and stop with it.
- **The Server's Effect scope supervises each connector.** Initial readiness is required before
  the Server listens. Exit or a failed health probe restarts it with bounded exponential delay. A
  failing connector degrades Server health without interrupting others. Shutdown closes clients
  first, then reaps process groups.
- **Private transport.** A mode-0700 temporary Unix socket carries MCP Streamable HTTP and account
  provisioning. A per-process control credential goes over stdin, and the pipe tells the connector
  when the Server dies. Account tokens persist in mode-0600 records under Server-private storage.
- **Logical URLs.** Connections keep stable URLs under `https://hosted-mcp.haus.invalid/`, which
  never resolve. Only a catalog preset uses the private transport; a custom URL cannot select a
  connector process. Server membership, connection secrets, and Project grants remain the
  authorization boundary.
- **Observability.** Logs report readiness, failures, and restart counts. Connector output,
  sessions, tokens, and tool bodies never enter logs or telemetry.

## Consequences

- Adding a connector means a catalog definition, a package, and its verification, not another
  service deployment or another copy of process supervision.
- A connector's account worker pool keeps per-account isolation, deadlines, capacity limits, and
  idle eviction inside the connector.
