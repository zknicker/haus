---
summary: How the Server runs, packages, and supervises its hosted MCP connectors (Skool today), how a person connects a Skool account, where account sessions live, and how to verify the connector.
read_when:
  - running or extending Haus-hosted MCP connectors
  - provisioning a private Skool account
  - changing hosted MCP worker limits or account isolation
  - packaging hosted MCPs in a Server release
---

# Server-hosted MCPs

Haus Server starts, supervises, and stops its hosted connectors over a private transport, and holds
their credentials ([ADR 0042](../adr/0042-server-owns-hosted-mcp-processes.md)). Each connector is
its own language package and process but ships inside the Server release. Skool, the only one today,
is the Python package in `apps/hosted-mcp`; supervision is in `apps/server/src/hosted-mcp`.

`bun run dev` packages it into `.context/hosted-mcp/<id>` before the Server starts, and
`scripts/build-haus-server-artifact.mjs` packages it with a frozen CPython and its `uv.lock`
dependencies into `share/haus-server/hosted-mcp/<id>`. Hosts install no Python.

## Connect a Skool account

Open desktop Settings → Connections → Skool and sign in to Skool in the isolated tab that opens.
Haus captures only that tab's session, and the Server, after checking Owner or Admin access,
provisions the account over the private socket. The connector stores its bearer token on the
Server; the App, Computers, and Agents never see it. Then choose Agent access in the connection's
settings. Reads work while the desktop App is closed. Web setup needs the desktop App, and Google
or Apple SSO inside Skool is not yet verified live.

Skool sessions expire and need a desktop reconnect. Removing the Haus connection removes its grants
and the Server's credential.

## Process and storage

Account records live under `HAUS_ATTACHMENT_ROOT/.hosted-mcp/skool/accounts`, outside immutable
releases, with mode `0600` files in `0700` directories. A Server restart or update keeps them. Any
backup of Server storage must include this subtree.

The Server waits for each connector to be ready before it listens, probes it every few seconds, and
restarts only the failed connector with growing delay. `/healthz` reports `hostedMcps` readiness
and restart counts and turns `degraded` during recovery. The connector's worker pool limits,
deadlines, and size caps live in its source; they bound processes and requests but are not an OS
memory sandbox.

The standalone `hosted-mcp login`, `serve`, `smoke`, and `revoke` commands are for isolated
connector trials and do not configure the built-in connection.

## Verify

```sh
bun run hosted-mcp test
node scripts/package-hosted-mcp.mjs .context/hosted-mcp/skool
bun test apps/server/src/hosted-mcp/supervisor.test.ts
```

Packaging checks imports, readiness, every tool schema through a real MCP client, and provisioning,
without contacting Skool. A real desktop sign-in and one authorized private read are the live proof.
