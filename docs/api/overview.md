---
summary: API ownership across hosted tRPC, Computer attachment protocol, and scoped Agent HTTP routes.
read_when:
  - changing Server routers, Computer protocol, Agent HTTP routes, or shared API types
  - adding a first-party cross-boundary capability
---

# API overview

```text
App -- tRPC --> Server
Computer -- attachment protocol --> Server
Agent CLI -- localhost proxy --> Computer -- scoped HTTP --> Server
Outside system -- Trigger bearer secret --> Server
```

`packages/haus-api/src/` owns shared Zod and TypeScript contracts. Server routers live under
`apps/server/src/haus-api/`. Computer protocol handling lives in `apps/computer/src/`. The
OpenAPI document describes the managed Agent HTTP surface plus the public inbound Trigger route,
and generates `src/generated/openapi.d.ts`.

The `@haus/api` package root is a browser-safe contract surface. It must not import Node built-ins
or re-export modules that do. Browser clients may use the root for types and browser-safe values;
narrow subpaths remain preferred for values. Node-only implementations live under explicit
`@haus/api/node/*` exports whose package conditions exclude browser resolution. The Website build
rejects any `node:*` module that enters its browser dependency graph.

`POST /api/triggers/:triggerId` is the one first-party route authenticated by a per-Trigger
bearer secret instead of a human AppSession, a Computer credential, or a runner credential; see
[Triggers](triggers.md).

Server is authoritative for collaboration and authorization. Computer is authoritative for local
execution facts and reports bounded state through typed protocol messages. Realtime notifications
invalidate or update durable Server reads; clients recover after reconnect by refetching Server
state.

The attachment protocol negotiates heartbeats after bootstrap without changing the stable bootstrap
frame. Computer closes a connection that misses the negotiated acknowledgement deadline and its
resident supervisor reconnects; Server independently expires negotiated Computers that stop sending
heartbeats. Heartbeats require an explicit post-bootstrap opt-in, so either Server or Computer can
roll out first without changing the behavior of an older peer. The app-level heartbeat keeps Raft's
30-second interval and 60-second timeout.

Independently of that opt-in, Server pings every attachment socket at the WebSocket transport
level, which any client answers, every 10 seconds, and reaps a socket that stays silent for 30
seconds as a `heartbeat-timeout` disconnect. Any inbound frame counts as alive. This is the whole
offline-detection contract: a vanished Computer reads offline within 40 seconds of its last frame,
and the disconnect announces `server.updated{scope:'computer'}`. No client probes presence. Server's
live attachment registry, not the stored `health` column, decides whether `computer.list` reports a
Computer as connected. `computer.update`, the one action that must not trust a socket that may be
inside that window, probes its target before sending the update frame: it pings the live socket,
treats a pong or any inbound frame within 3 seconds as present, and otherwise reaps the socket
through the same generation-guarded `heartbeat-timeout` path and rejects the Computer as not
connected.

After bootstrap, Computer sends its bounded management-event outbox in a separate system-event
report. Server inserts those stable event ids idempotently and also records the connection events it
observes itself. The App pages through the retained history with the focused
`computer.systemLog` query, so the log remains available while Computer is offline and no page
grows without bound. Keeping the report separate lets older peers ignore the capability without
rejecting the ordinary inventory report.

When Claude Code starts a turn on its own to report background work, Computer sends
`agent-subagent-wake` ([runtime drivers](../../specs/runtime-drivers.md#background-work)). Server
queues it as a chatless inbox item and starts it as a chatless run: a `start` frame with
`chatId: null`, one `subagentWake` attention, and no inbox items; the runner mint
for that run carries `chatId: null` too. Only a Computer that sends the request can receive such
a start, so the frame needs no protocol bump.

Cross-boundary types use Haus product nouns and narrow discriminated unions. Do not add aliases
for the retired standalone Runtime or SDK surfaces.

`computer.refreshInventory` is an Owner/Admin mutation for one attached Computer. Server sends a
correlated `inventory-refresh-request` and waits up to 30 seconds for `inventory-refresh-result`.
Concurrent requests for the same Computer share one scan. A successful response replaces only
the stored runtimes and models, then emits a Computer update event before the mutation completes.
Failed, disconnected, or unanswered requests preserve the last inventory. Computer separately
reports refreshed usage. These optional frames leave older peers' ordinary reports intact.

Computer protocol 26 adds the Cursor model catalog to inventory and the resolved model to each
Cloud Agent Run. Computer protocol 27 adds the stable `failureCode` and `failureFingerprint` to each
settled turn summary, which the strict summary schema of a protocol-26 Server would reject. Computer
protocol 28 adds per-model `features` to inventory (the inventory schema is strict, so a
protocol-27 Server would reject a report that carries them), the `delegating`, `generating_image`,
and `generating_video` turn operation categories, the served journal's `failure` and
`failedToolCount` fields, and the batched `agent-execution-outlines-request` and `-result` frames
behind `agent.executionOutlines`. Computer protocol 29 adds the `state` discriminator to the
`haus cloud-agent start` response (`started` receipt or freshness `held`), which a protocol-28
Computer's strict receipt schema would reject after the Server had already recorded the work.
Protocol 29 also removes the retired `cloud-agent-work` body kind from the Agent CLI's message
schemas: launch Messages are `text`, and linked work arrives under `cloud_agent_works`
([ADR 0044](../adr/0044-cloud-agent-work-is-referenced-not-embedded.md)).
Computer protocol 30 adds the Owner-only `computer-secrets-request` and `-result` frames
behind `computerSecrets.connect`, `refreshItems`, and `disconnect`, and the inventory `secrets`
field, which a protocol-29 Server's strict inventory schema would reject
([Computer Secrets](../features/computer-secrets.md)).
Computer protocol 31 renames the Agent CLI's shared drive family to `haus files` and adds the
required `summary` to the Agent list result, which a protocol-30 Computer's strict list schema
would reject.
Computer protocol 54 adds `inventory.onePassword.vaults`, a per-vault use on connect and edit,
and a required vault id on disconnect. The old single-vault settings are unavailable to older
Apps when the Computer reports the new inventory.
Server and Computer therefore ship each in the same release, and
the release requires an exact match: Server accepts ordinary work only from a Computer that reports
protocol 54. A protocol-53 or older Computer
connects in bootstrap mode, which keeps update control but cannot execute ordinary work, so the
Computer artifact must publish before the Server is promoted
([release prerequisites](../operations/releases.md#prerequisites)). App protocol 8 gates the unread Inbox, the removal of Needs you
and Done, and the shared notification facts. Haus App 5.0.0 and iPhone 5.0.0 send that version.
Older installed clients require an update, and an already-open hosted App requires a reload.
App protocol 10 added the chatless dream run; heartbeats retired it (ADR 0052), so no turn trigger
is `{ kind: 'dream' }` any more, while `agent.onLifecycle` may still carry `chatId: null`.
App protocol 11 links Cloud Agent work instead of embedding it
([ADR 0044](../adr/0044-cloud-agent-work-is-referenced-not-embedded.md)): Messages no longer
carry a `cloud-agent-work` body, and each `cloudAgentWork.listActive` row drops its launch
Message fields for a `location` plus the delegating Agent's stored `agentName`. A protocol-10
client gets the update-required response. App protocol 13 is the Channels-and-Tasks cutover
([ADR 0053](../adr/0053-channels-and-tasks-are-the-only-places.md)): Threads, boards, and the Task
Inbox are gone from the wire, and Tasks are places. App protocol 14 removes Server onboarding
([ADR 0059](../adr/0059-haus-starts-empty-without-cove.md)): `ServerDetail.onboarding`,
`Agent.factoryKind`, and `server.createCove` are gone, so a protocol-13 App gets the
update-required response instead of failing to decode. App protocol 15 makes `repo.list` the
Server's own records and moves GitHub's answer for each repo to `repo.access`, asks
`repo.reachable` about one GitHub account at a time, and adds `server.changes`.
