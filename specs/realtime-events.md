---
summary: Realtime events contract. One tRPC subscription per event type, id-only notifications, a normalized per-message transcript cache answered by tail reads and entity invalidation, coded refusals, and React Query recovery anchored to subscription start.
read_when:
  - adding, changing, or removing a realtime subscription or event payload
  - changing how the App, iPhone app, or push consumes Server events
  - changing subscription restart, reconnect, membership-loss, or window-focus recovery
  - changing the transcript cache, chat.message entities, list seeding, or tail reads
---

# Realtime events

Payload schemas live in `packages/haus-api`: Chat events in `src/chat-events.ts`, Task and Issue
events in `src/task.ts` and `src/issue.ts`, Server-level events and refusal codes in
`src/realtime-events.ts`, and the rest beside their noun. Each stream's procedure is in its
feature router under `apps/server/src/haus-api/`.

## Principles

1. **One focused subscription per event type.** Each has its own procedure, payload schema, and
   exactly one App hook that owns its cache update. No union stream and no client-side `switch`
   over event types.
2. **Events are notifications; reads own state.** Nothing replays. There is no cursor, catch-up
   walk, or event log. Recovery is refetching reads.
3. **Events carry ids and small facts, never rows.** The App answers an event by invalidating
   reads. New messages are the one exception: they get a tail read, because invalidating a loaded
   transcript would refetch every page. Duplicate, late, and reordered events converge because
   the read is the truth.
4. **Messages are append-only.** Haus has no message edit or delete. The only mutable parts of a
   message are its annotations (reactions, claim card, decision, linked image generations, and
   the previews of Tasks it started). Only whole Chats and Servers are deleted.
5. **A failure ends one stream, never the others.** An unexpected Server error ends only its
   subscription. The App restarts each subscription independently with backoff.
6. **Refusals are coded.** Only `membership_lost` clears a Server's caches.

An idle App receives no realtime traffic: publishers announce only real changes.

## Streams

Every Server-rooted stream takes `{ serverId }`, checks Server membership at start, and rechecks
it before each delivery. The audience column is the additional rule. Every invalidation uses
`refetchType: 'active'`: active reads refetch, inactive reads are marked stale.

### Chat and Task streams

| Procedure | Audience | App response |
| --- | --- | --- |
| `chat.onMessageCreated` | Chat access | Tail read every cached transcript list for the Chat; for a Task message, refresh the Task's reads and its origin Channel's loaded pages; invalidate `chat.list`, `chat.search` |
| `chat.onMessageReactionUpdated` | Chat access | Invalidate the message entity, `chat.search`, `claim.list` |
| `chat.onRead` | The reader only | Invalidate `chat.list` unless it already shows zero unread; a Task read refreshes the Task's reads |
| `chat.onLifecycle` | Chat access; `deleted` reaches every Server member | Invalidate `chat.list`, `chat.listArchived`, `chat.get`, `agent.chats`; `deleted` also runs the Chat-loss purge |
| `claim.onChanged` | Chat access | Invalidate the message entity and `claim.list` |
| `decision.onChanged` | The addressee always, even after the Chat is deleted; others by Chat access | Invalidate the message entity; for the addressee, `decision.listOpen` |
| `imageGeneration.onUpdated` | Chat access, one event per linking message | Invalidate that message entity |
| `taskLabel.onUpdated` | Every member | Invalidate `taskLabel.list` |
| `reminder.onUpdated` | Owner or Admin, rechecked per delivery | Invalidate `reminder.list`, `reminder.runs`, `reminder.history` |
| `task.onCreated` | Every member | Invalidate `task.list`, `task.listActive`; recover the origin Channel's loaded pages |
| `task.onUpdated` | Every member; also one per Task a new message references | Refresh the Task's reads; invalidate `task.list`, `task.listActive` |
| `task.onFollowUpdated` | The follower only | Refresh the Task's reads |
| `issue.onCreated`, `issue.onUpdated` | Every member | Invalidate `issue.list`; `onUpdated` also that Issue's `issue.get` |
| `issue.onCommented`, `issue.onSubscriptionUpdated` | Every member; subscription events to the subscriber only | No App consumer |

A Task's preview rides its origin Channel's `chat.messages` pages, so a Task message, read,
follow, or state change recovers that Channel's loaded pages, and only while a cached preview or
Task detail names the Task.

### Server-level streams

A null id means "refresh the whole family".

| Procedure | Audience | App reads to invalidate |
| --- | --- | --- |
| `agent.onUpdated` | Every member | `server.bySlug`, the Agent's reads (or every Agent's when the id is null), `agent.list`, `chat.list` |
| `agent.onContextUpdated` | Every member | `agent.context` for that Agent ([Sessions](sessions.md#context)) |
| `computer.onUpdated` | Every member | `server.bySlug`, `computer.list`, `computer.systemLog`, Agent activity and delivery state, `agent.list`, `stats.live` |
| `computer.onDesktopActivity` | Every member | `computer.desktopActivity`; volatile, mounted only by the Device page ([Computer use](computer-use.md)) |
| `mcp.onUpdated` | Every member | `mcp.list` and its detail reads |
| `repo.onUpdated` | Every member | `repo.list`, `repo.reachable` |
| `project.onUpdated` | Every member | No App consumer; `chat.onLifecycle` refreshes the chat list |
| `server.onUpdated` | Every member | `server.bySlug`, `server.list` |
| `member.onUpdated` | Every member | `member.get`, `member.list`, `chat.list`, `server.bySlug` |
| `invitation.onUpdated` | Owner or Admin | `invitation.list` |
| `modelConnections.onUpdated` | Every member | `modelConnections.list`, `modelConnections.signIn` |
| `artifact.onUpdated` | Every member | `artifact.list`, `artifact.creators`, and the file's reads (or all when the id is null); list invalidation is throttled per Server to at most every 300 ms |

**`server.onUpdated` is the membership sentinel.** A stream rechecks membership only when its own
topic delivers. Every publish that can revoke membership (Server deletion, member departure) also
publishes `server.updated`, so the sentinel's recheck fails and ends it with `membership_lost`.
Its App handler runs the Server-loss path for every sibling.

**Member events always name the member.** Every publisher supplies `memberId`.

**Kept streams.** `agent.onLifecycle`, `agent.onActivity`, `agent.onExecutionJournal`,
`chat.onEngagement`, `chat.onThought`, and `chat.onComposition` carry volatile state and re-read
their live projections on every start.

## Server rules

One typed in-process topic per event type lives under `apps/server/src/realtime/`.

- **Build and validate before commit.** A mutation calls `prepare` with the event built from the
  rows it is about to commit. `prepare` validates against the `@haus/api` schema and throws on a
  malformed event, so a publisher bug fails the mutation before anything durable happens.
- **Publish after commit, never throwing.** `publish` runs after commit, logs any failure without
  the payload, and never throws to the caller. A committed write always returns its receipt. A
  rollback publishes nothing.
- Reader-only events carry an `audienceUserId` envelope field that never reaches the wire.
- Topics are in-process. Multi-process fan-out is out of scope.

One factory, `realtimeSubscription`, builds every root stream:

1. Authorize at start: Server membership plus the stream's role authority.
2. Filter per event: a wrong `serverId`, a wrong audience, or a failed per-event access rule skips
   the event without ending the stream.
3. Recheck membership and role per event.
4. A failed membership check ends the stream with `FORBIDDEN` and `hausRefusal:
   'membership_lost'`. A failed role check ends it with `FORBIDDEN` and `hausRefusal:
   'role_required'`. A per-Chat stream naming a Chat the Server does not have ends with
   `NOT_FOUND` and `hausRefusal: 'chat_missing'`. Nothing else produces a `hausRefusal`.
5. An unexpected error ends only that stream as `INTERNAL_SERVER_ERROR` and is logged. Never
   translate an unknown error into a refusal.

Socket logging records the procedure path, tRPC code, error class, and user id, never inputs or
payloads.

## App rules

### Topology

- `server.onUpdated` and `member.onUpdated` mount for every accessible Server, so renames,
  departures, and deletions of non-active Servers land.
- Every other root stream mounts once per window, for the active Server only.
- `reminder.onUpdated` and `invitation.onUpdated` mount only for Owners and Admins and unmount on a
  role change.
- Per-Chat streams mount per mounted Chat view (shown or kept).
- Each stream has one hook under `apps/website/src/hooks/realtime/` or beside its noun's hooks.
  Message notifications consume `chat.onMessageCreated` and `chat.onRead` through those same
  hooks and fire on live events only, never on recovery reads.

### Normalized transcript cache

- **Transcript lists** are `chat.messages` infinite queries. Each page holds ordered message ids,
  paging, and the immutable layout facts the row model groups by. Nothing mutable stays on a list.
- **Message entities** are `chat.message({ serverId, chatId, messageId })`, one entry per message,
  holding the message and the previews of Tasks it started. Rows render by id, so a row
  re-renders only when its own entry changes.
- **Search results never seed entities.** `chat.search` rows come from a different projector and
  are invalidated, never patched.
- **Entity policy.** The `chat.message` family is registered with `setQueryDefaults`:
  `staleTime: Infinity`, no focus or reconnect refetch. Entities stay fresh only through targeted
  invalidation and list reseeding. An entity refetches when invalidated while observed, or when
  an observing row finds it missing.
- **Loaded pages stay loaded.** No `maxPages` and no rollover; rendered rows join and never leave.
  Memory and observers grow with how far the viewer scrolled. That is an accepted tradeoff.
- **Hidden kept views observe nothing.** They pass `subscribed: false`, so an invalidation only
  marks their entries stale until reveal.
- **Only canonical projections seed.** `chat.messages` pages, tail reads, and `chat.message`
  write entities, in one batch inside the list's `queryFn`. Every list and tail read checks its
  `AbortSignal` before seeding, so a cancelled read never writes.
- **No batch entity read.** `httpBatchLink` folds one tick's `chat.message` calls into one POST.

**New messages get a tail read.** `chat.onMessageCreated` sets a `tailNeeded` bit on each loaded
or loading list for the Chat. List operations are serialized per key; after the current one
settles, one tail read drains the bit.

- A list whose newest page is not loaded is marked stale when inactive and left alone when active.
- A list whose `scannedThroughSequence` already covers the event does nothing.
- Otherwise read `chat.messages` after `scannedThroughSequence` with the list's own filter, seed,
  append ids deduplicated in sequence order, and repeat until caught up. A filtered list resumes
  after what it scanned, not after its last match. A tail read is idempotent.

**Changed annotations: cancel, then invalidate the entity.** For each affected message id, add it
to the Chat's dirty set, `cancelQueries` on the exact entity key, then invalidate it. Every list
read that settles for the Chat re-invalidates the current dirty ids, and the set clears only when
the Chat has no list read in flight. So a list read that started before the event cannot leave an
older copy.

**Optimistic state stays out of the cache.** Pending rows retire when a seeded entity carries
their nonce. Optimistic reactions are an app-local overlay that clears when the mutation settles,
with no entity write and no rollback.

`apps/website/src/lib/targeted-read-coalescer.ts` owns tail reads, list recovery, dirty sets, and
every realtime invalidation, coalesced per key within one animation frame.

## Refusal classes

| Signal | App action |
| --- | --- |
| `FORBIDDEN` + `membership_lost` | Final for every stream of that Server. Run the Server-loss path once, fall back to unavailable if it was active, invalidate `server.list`. |
| `NOT_FOUND` + `chat_missing` | Run the Chat-loss purge for that Chat; its per-Chat streams stop and never retry. |
| `FORBIDDEN` + `role_required` | Stop that one stream. Clear nothing. It remounts if a role change authorizes it. |
| `UNAUTHORIZED` | Refresh the access token and restart with backoff. Final when the session is revoked. |
| Anything else | Not a refusal. Restart with backoff. |

**Server-loss path**, idempotent per Server: close every stream of that Server, abort the
coalescer's reads for it, then cancel and remove every query scoped to that Server, including
`server.bySlug` matched by result identity. A tested exception list keeps global data.

**Chat-loss purge** runs the same steps for one Chat: close its streams, abort its tails, remove
its lists and entities, drop its pending rows, and evict its kept view. A view mounted after the
deletion hears no lifecycle event; its first per-Chat stream start is refused with `chat_missing`,
which runs the same path.

## Recovery

`staleTime` alone schedules nothing. These are the triggers:

| Trigger | Action |
| --- | --- |
| Stream start (first start, resubscribe after reconnect, restart after failure) | The stream reconciles only its owned reads fetched before this start. Message, reaction, read, follow, and claim streams bulk-refetch the active Server's cached transcript lists plus their own list reads. Server-level streams invalidate their table row. |
| Stream error or completion | Any end that is not a refusal restarts that one stream with capped backoff (1 s to 30 s). An unsubscribe the App made is not a completion. |
| Socket reconnect | No pass of its own. Every stream resubscribes, and its start reconciles. |
| Window focus | After 500 ms, refetch active reads older than 3 minutes. `chat.message` never refetches on focus. |
| Mount or observe | React Query's normal stale rule. An entity refetches only when invalidated or missing. |

**Start-anchored recovery.** The Server registers a stream's listener before tRPC answers
`started`, so a read sent after `started` cannot miss that stream's events. Each start takes a
mark: reads whose data or in-flight fetch began before it are cancelled and refetched, and later
reads are skipped. A burst of starts shares one short settle window. Agent lifecycle streams own
activity only; an Agent's message recovers through the message stream.

**Bulk list recovery.** Entities are never recovered one by one. Recovery refetches each
transcript list's loaded pages, which reseed their entities.

**Liveness.** The App's tRPC socket pings every 15 s and reconnects a stalled socket. Every socket
operation goes through the App's one tRPC client: a second client on the same socket reuses
operation ids and silently replaces live subscriptions. A tail step that has not settled within
20 s is logged and releases its list. The iPhone's SSE streams get Server pings every 15 s and a
45 s idle timeout, and its queries use a separate URL session from its streams.

**Residual limitation.** A frame dropped on a live stream that never errors, in a window that
stays focused, stays missing until the next focus after the stale window, a reconnect, a restart,
or a later event on the same Chat. This is accepted.

**Forbidden:** periodic reconnects, periodic refetch timers for realtime-covered reads, remount
refetches beyond React Query's stale rules, client replay, and a heartbeat carrying a global
sequence (it is a cursor that cannot name the stale Chat).

## iPhone

The iPhone app follows the same model in its own store: an entity map keyed by message id, ordered
id lists per open transcript, tail reads on new messages, the dirty-set rule for annotations, and
independent per-stream restart that reloads only the projections that stream owns. Refusals follow
the App's classes.

## Push

Push subscribes to the in-process `message.created` topic after commit. It is best effort: a
crash between commit and publish loses the push.
