---
summary: Who talks to whom across Haus. App tRPC, the runner socket, the Computer attachment protocol, scoped Agent HTTP routes, and the public Trigger route; where each contract lives; how offline detection and protocol versions work.
read_when:
  - changing Server routers, the runner or Computer protocol, Agent HTTP routes, or shared API types
  - adding a first-party cross-boundary capability
  - bumping the App or Computer protocol version
---

# API overview

```text
App ------------ tRPC -----------------> Server
Runner --------- runner socket --------> Server   (Agent loops; `haus` CLI calls with a run credential)
Computer ------- attachment protocol --> Server   (tools, Drive folder, inventory)
Outside system - Trigger bearer secret -> Server
```

The runner never talks to a Computer; every frame between them passes through the Server
([Runtime drivers](../../specs/runtime-drivers.md)). `packages/haus-api/src/` owns the shared Zod
and TypeScript contracts. Server routers live under `apps/server/src/haus-api/`, one folder per
feature. `packages/haus-api/openapi.yaml` describes the Agent HTTP surface and the public Trigger
route; `bun run --cwd packages/haus-api generate` regenerates `src/generated/openapi.d.ts`.

## Rules

- The Server is authoritative for collaboration and authorization. A Computer is authoritative for
  local machine facts and reports bounded state in typed frames.
- Realtime events are notifications. Clients recover by refetching Server reads
  ([Realtime](realtime.md)).
- The `@haus/api` package root is browser-safe. Node-only code lives under `@haus/api/node/*`, and
  the Website build rejects any `node:*` module in its browser graph.
- `POST /api/triggers/:triggerId` is the one route authenticated by a per-Trigger bearer secret
  ([Triggers](triggers.md)).
- Cross-boundary types use Haus product nouns and narrow discriminated unions.

## Offline detection

The Server pings every attachment socket at the WebSocket level and reaps one that stays silent
too long as a `heartbeat-timeout` disconnect. Any inbound frame counts as alive. A vanished
Computer reads offline within about 40 seconds, and the disconnect emits
`server.updated{scope:'computer'}`. No client probes presence. The live attachment registry, not
the stored `health` column, decides whether `computer.list` reports a Computer as connected.
`computer.update` alone probes its target first, because it must not trust a socket inside that
window.

## Protocol versions

`packages/haus-api/computer-protocol.json` holds the Computer protocol version, and
`appProtocolVersion` in `packages/haus-api/src/app-protocol.ts` the App's.

- The Server accepts ordinary work only from a Computer on its exact protocol version. An older
  Computer connects in bootstrap mode, which keeps update control and nothing else, so the
  Computer artifact must publish before the Server is promoted
  ([release prerequisites](../operations/releases.md#prerequisites)).
- An App on an older protocol gets the update-required response instead of failing to decode.
- Bump a version when a peer's strict schema would reject the new shape. Adding an optional frame
  that older peers ignore needs no bump.
