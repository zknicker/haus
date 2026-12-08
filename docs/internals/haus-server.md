---
summary: Haus Server invariants and the reasons behind them. Identity and sessions, the PostgreSQL pool split, Computer attachment, membership, schedulers and retention sweeps, attachment bytes, authorization, and shutdown.
read_when:
  - changing Haus Server creation, slugs, membership, roles, or invitations
  - changing hosted PostgreSQL connections, schema invariants, or Server authorization
  - changing the reminder scheduler or a retention sweep
  - changing Cloudflare Access identity mapping or Haus sessions
  - changing hosted attachment storage or recovery
  - changing Computer login, attachment, or update admission
  - changing Server shutdown order, bounds, or signal handling
  - adding a Server setting
---

# Haus Server

The hosted Server (`apps/server`) owns collaboration state in PostgreSQL and serves tRPC over HTTP
and WebSocket. App, runner, and Computers all connect to it. It never dials out to any of them
([ADR 0019](../adr/0019-servers-own-collaboration-computers-own-execution.md),
[ADR 0057](../adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md)). Agent delivery
has its own doc: [Agent delivery](agent-delivery.md).

## Identity and sessions

Cloudflare Access authenticates humans. The Server accepts a signed assertion only at
`/auth/complete` and `/auth/session`, checks the exact issuer and audience, and resolves the exact
subject to a prelinked Haus User and one of that User's verified email aliases. Email, name,
avatar, and role claims never create or merge identities. There is no public signup.

The Server stores only SHA-256 hashes of its opaque access and resume tokens. An access token
lives at most 60 seconds and never past the assertion's expiry. A resume token lives at most 14
days, and every resume still needs a fresh assertion for the same subject. Each request and socket
operation resolves the Haus User itself, so concurrent humans never share request state.
[Auth](../api/auth.md) owns the wire contract.

A Computer's management login (`haus-computer login`) is a separate, revocable session that only
narrow Computer-management endpoints accept. Attachment sockets authenticate with a Server-scoped
Computer credential whose hash the Server stores. Neither carries Chat or Agent authority.

## PostgreSQL

The Server opens two pools: one for plain queries and one for `db.transaction` alone
(`apps/server/src/postgres/connection.ts`). Bun's pooled `SQL` client can hand a connection that an
open transaction holds to a plain query, which strands the transaction's Server row lock and wedges
every later write. Separate pools hold the invariant until Bun isolates reserved connections.

Production sets `BUN_FEATURE_FLAG_DISABLE_SQL_AUTO_PIPELINING=1` (`.env.schema`) so a rollback to
an artifact embedding Bun 1.3.5 stays safe. Remove it when no such artifact is a rollback target.
Bun reads the flag before JavaScript starts, so it has to reach `config/server.env`; declaring it
in the schema alone does nothing.

Invariants live in the database, not only in TypeScript. Every collaboration row carries
`server_id`, and composite foreign keys bind Chats, participants, messages, reads, and memberships
to one Server. Roles, Chat shape, message sequences, nonces, and DM pair order fail closed in
PostgreSQL. Every relation and check uses the opaque Server id. The slug is only the address at
`/s/<slug>` and never changes.

`apps/server/drizzle/postgres/` holds the migration history. `bootstrap.ts` applies it to an empty
database and keeps no second schema. Production activation applies pending migrations before it
switches releases. The application role has DML and no DDL.

## Computer attachment

Each Computer keeps one outbound `/computer/attachment` socket per Server. Every socket opens with
bootstrap protocol version 1, which carries only product, protocol, and update facts, so it stays
safe across Computer-first rollouts and Server rollbacks. The Server admits ordinary reports,
invocations, and control only at the current protocol
(`packages/haus-api/computer-protocol.json`). An older Computer stays connected as
`update-required`: signed update control works and everything else fails closed.

Setup persists an attachment idempotency key before the Server issues a credential, so a crash
after the Server commits recovers the same Computer instead of creating a second one. An update
downloads and verifies while work continues, then closes admission and waits for in-flight work
with no deadline before it swaps the app bundle.

Only Owners and Admins attach Computers. `computer.list` shows them every Computer and shows a
Member only the ones they attached. Every member can read a Computer's usage snapshot, which it
reports once a minute.

## Membership and invitations

`resolveServerMemberAuthority` in `@haus/api` is the one rule for role changes, shared by Server
and App. A Server always keeps one Owner. Every remove, demote, and leave locks the `servers` row
before it counts Owners, so two Owners racing to unseat each other serialize and one commits. Any
change that grants authority or takes access away requires typing the Server's slug, and the
Server checks it inside the transaction.

Revoking a membership sets `revoked_at` and keeps the row, because messages and DM pairs point at
it. A returning human reuses the row in a new numbered stint. A DM records both stints, so the
returner cannot read the old DM while the peer still can.

An invitation is email-bound, single-use, and expires after seven days. Haus stores only the
token's hash and sends no email. Acceptance compares Cloudflare's signed email to the User's
verified aliases. The invitation address is a target, never an identity.

## Creation and deletion

`server.create` commits the creator's User, the Server, the Owner membership, and `#all` in one
transaction. A new Server starts empty: no Computer, Agent, or Project
([ADR 0059](../adr/0059-haus-starts-empty-without-cove.md)). A taken slug rolls the whole
transaction back.

Deletion tombstones the Server and revokes access at once, then purges its rows and attachment
bytes in the background. The slug stays taken until the purge finishes. Foreign keys between
Server-owned rows are deferred so the whole cascade settles at commit. Startup retries every
tombstoned Server.

## Authorization

`apps/server/src/servers/server-access.ts` is the single membership gate. Every query, mutation,
and subscription resolves membership through it before it touches data. A Task Chat's access
resolves through its parent Chat, the Project's channel. Realtime streams recheck access before each delivery, skip events for
Chats the viewer cannot read, and end with the coded `membership_lost` refusal when membership
ends. App checks are presentation only.

A procedure error that is not a `TRPCError` reaches the client as a generic
`INTERNAL_SERVER_ERROR`, redacted by `haus-api/unexpected-errors.ts`. A deliberate `TRPCError`
keeps its message, so write that message for people.

## Reminder scheduler

One scheduler ticks on boot and then every 15 seconds. Row locks with `SKIP LOCKED` serialize
ticks, and a unique logical-fire key prevents a duplicate fire after a lost response or restart.
One overdue slot fires, and a recurring cadence advances from now, so missed slots never burst. A
fire writes its log row, the Agent's inbox item, and reminder state in one transaction, with no
network, model, or script work inside it. It writes no Chat message
([ADR 0026](../adr/0026-automation-provenance-rides-the-agents-message.md)). The Agent's Machine
runs a reminder script once, with a timeout and a restart-durable result marker.

## Retention sweeps

Hourly sweeps run on boot and then on their interval, off the request path, and are idempotent.

- Reminders: a `fired` or `canceled` reminder expires 30 days after it settled, and each fire
  expires 30 days after `fired_at`, so a recurring reminder keeps its recent history.
- Triggers: a deleted Trigger is a tombstone for 30 days, and each fire expires 30 days after
  `received_at`.
- A sweep never deletes a fire, or the parent of a fire, whose wake is still unseen in
  `agent_inbox`. A fire counts as handled only once the Agent saw it.
- Provenance outlives all of it. `message_causes` snapshots what the mark says and has no foreign
  key to the automation, so a swept fire leaves the Agent's answer marked.
- An `in_review` claim unchanged for 7 days closes, one transaction per claim, and publishes
  `claim.changed` like any other change.

## Attachment bytes

`HAUS_ATTACHMENT_ROOT` is a `0700` root of hashed per-Server `objects/` and `staging/` directories.
Clients send only opaque ids. Authorization resolves a row before storage is touched, and names,
MIME types, and URLs never become paths. Leaf opens refuse symlinks.

An upload streams into a private staging file, enforces 50 MiB regardless of `Content-Length`,
fsyncs, commits `finalizing`, renames into place, fsyncs both directories, and commits `ready`.
Startup reconciles anything past `finalizing` against PostgreSQL and stops on contradictory bytes.

## Shutdown

`SIGTERM` or `SIGINT` closes the application scope (`haus-server-shutdown.ts`) in LIFO order, with
each step bounded at 5 seconds, so one stuck client close cannot keep the hosted MCP processes
running. A `[haus] shutdown steps:` line logs every step's duration. `haus-server-stop.ts` always
ends the process and exits 1 after 15 seconds, under launchd's 20-second limit. The explicit exit
matters: a signal handler cancels the default exit, and `bun --watch` keeps a drained process
alive.

## Server settings

Server settings apply to every Agent on the Server. Members read them and only an Owner changes
them. Today the one setting is idle compaction (`servers.idle_compaction`, default off), which the
runner hears through `runner-runtime-settings`
([Runtime drivers](../../specs/runtime-drivers.md)).

## Production

Production is one Mac mini serving `https://haus.chat` through a Cloudflare Tunnel, with
PostgreSQL and attachment storage local. See [Haus Server deployment](../operations/haus-server-deploy.md).
