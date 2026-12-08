---
summary: Agent activity contract. Semantic activity events, the live current-activity projection, execution journals the runner syncs to the Server, who may read which, and the surfaces that show them.
read_when:
  - changing Agent activity events, presence dots, or the Inbox's live Agent rows
  - changing the Agent profile Activity tab, the Server Activity page, or Turn Details
  - changing tool-to-activity mapping or the execution-evidence boundary
---

# Agent Activity

Activity answers two questions without turning execution into Chat content:

- **What is happening now?** The current-activity projection shows each Agent's unsettled work.
- **What happened before?** Activity history is a durable list of summarized execution events.

Activity is Agent-scoped. One Agent owns one global session and one turn may touch several Chats,
so an event carries a `runId`, never claims a Chat owns the turn, and never enters a transcript.

## Semantic catalog

Categories are `agentActivityCategorySchema` in `packages/haus-api/src/agent-activity.ts`. The
Server writes `starting_work`, `received_message`, and `sending_message`. The runner writes the
rest. Copy is centralized; a current category renders with an ellipsis and settled phases render
in past tense. Current activity never adds a synthetic `Finished` row.

- `received_message` is history, not work. The Server writes one completed event when it consumes
  a notice-ack that marks queued work newly noticed by the accepted run. An ack naming only work
  the run already noticed, or a run no longer accepted, writes none. It is never the current label
  and never counts as a turn operation.
- `delegating` covers only the parent sub-agent call. The sub-agent's own tool calls never open
  activity; they are journal evidence nested under the parent call. A settled turn counts each
  sub-agent once.
- Turn operation counts (`agentTurnOperationCategorySchema`) add two turn-only categories,
  `generating_image` and `generating_video`. A native image or video tool opens `using_tool` while
  it runs but counts as the media it makes.

## Mapping evidence to activity

Mapping is conservative. A less specific truthful category beats a specific guess. The table is
`toolCategory` in `apps/runner/src/turn/run-activity.ts`.

1. Haus product boundaries map directly: message checks from the structured proxy, sends and turn
   lifecycle from Server write boundaries.
2. Known tools map through the explicit table.
3. Unknown and MCP tools are `using_tool`. Names, descriptions, inputs, and commands are never
   parsed for intent. A tool named `search` is not web search; `cat` in a shell call is not file
   reading.
4. A shell call whose whole command is one `haus` invocation (`isHausCliCommand`) opens no
   activity. Its work is already projected at the product boundary, so counting it again would
   double message checks and sends. A compound command (`haus … && curl …`) stays
   `running_command`.
5. Context compaction opens no activity but still lands in the journal.

An optional tool label crosses only when it is a canonical Haus display identity. Other names stay
on the machine and render `Using a tool…`.

## Event contract

The event shape is `agentActivityEventSchema`. Rules:

- Each producer assigns a monotonic `producerSequence` within the run.
- The Server validates the assigned Computer and active run, deduplicates
  `(serverId, agentId, runId, producer, producerId, producerSequence)`, assigns the next run-local
  `position` under the delivery/turn lock, persists, then broadcasts when the run is eligible for
  the current projection.
- `position` is the only order within a run. The recorded run start orders turns across Agents.
  Producer timestamps never resolve ordering.
- `operationId` is an opaque hex id (a hash of the runtime tool-call id) that pairs a `delegating`
  start with its settlement. It never reveals provider ids.
- Heartbeats and repeated identical states are not persisted.
- Events never contain reasoning, narration, drafts, URLs, search terms, paths, commands, tool
  inputs or outputs, authorization data, or file contents.

The Server exposes `agent.activityHistory` (run-local `{ runId, position }` cursor),
`agent.activeActivity` (unsettled-run snapshot), and one `agent.onActivity` subscription.

Current activity includes a run only after its acceptance ack. A dispatched but unaccepted run is
history only. The snapshot adds `runStartedAt`, the Server's `starting_work` time, which drives the
turn clock and survives reload. It also keeps `activeDelegations`: sub-agents started and not yet
settled, oldest first, at most 16, omitted when none. While a sub-agent runs, a settled step falls
back to `delegating` rather than `working`.

## Runner projection and execution journal

One runtime `TurnEvent` stream feeds two separate products:

```text
TurnEvent -> execution journal (detailed) -> redacted upload -> Server execution journal
          -> activity projection (semantic) -> Server activity journal
```

The execution journal is keyed by `runId`. It keeps tool-call ids, observed tool identity, inputs,
outputs, errors, timings, and reasoning blocks. A sub-agent's tool calls name the delegating call
as `parentToolCallId`, and that call carries a `subagent` record. A sub-agent the turn leaves
running settles `interrupted`. Record shapes live in
`apps/runner/src/journal/execution-journal/execution-journal-types.ts`.

Sync rules ([ADR 0048](../docs/adr/0048-execution-journals-sync-to-the-server.md)):

- The runner uploads each run's journal while it is written. The Server is the only reader and
  never asks a machine for evidence.
- Uploads carry a per-run sequence that only grows. An `open` record replaces everything before
  it, so a resent run never mixes with an older copy.
- The Server stores a frame only for a run it minted a run credential for, stores records
  idempotently, acks each frame, and announces `agent.onExecutionJournal` at most once a second per
  run. A run with nothing stored reads `{ status: 'missing' }`.
- The on-disk journal is the outbox. Unacknowledged runs younger than 30 days resend on every
  connect. A live run whose unacknowledged frames pass the queue cap while offline resends whole
  once it settles.
- Every record is redacted before upload: run credentials, secret-named values, token-shaped
  strings, credentials in URLs and headers. Absolute paths become `<workspace>/…` or `~/…`.
- The Server keeps a run's journal for 30 days after it started
  (`EXECUTION_JOURNAL_RETENTION_DAYS`).

Reasoning never reaches activity. The thought bubble
([ADR 0036](../docs/adr/0036-agent-thoughts-surface-as-condensed-phrases.md)) is a separate,
volatile `agent-thought` frame that the Server summarizes and discards.

## Access

- Every Server member may read summarized activity history.
- Execution journals and outlines are Owner and Admin only.
- Exception: anyone who can read a Task's chat may read that Task agent's journals, outlines, and
  change notices, because the Task chat shows run steps inline
  ([chat-timeline.md](chat-timeline.md#task-run-steps)). Captain journals stay Owner and Admin only.
- Agent creation provenance grants no extra access.
- Opening a Captain chat, Channel, or DM never fetches execution evidence. Turn Details fetches it
  only when the user opens it.

## Surfaces

### Current activity

The Activity page's Happening now rows render the projection with the turn clock. Which Chat an
Agent is answering is the typing strip ([ADR 0035](../docs/adr/0035-chat-engagement-shows-as-typing.md)),
not activity.

The projection consumes live events. Reconnect reads a fresh snapshot before applying later events
and keeps live events that arrive while an older snapshot request is in flight. A settled operation
falls back to `Working…`, a committed Agent message reads `Finishing up…`, and only the Server's
terminal turn event removes the Agent.

### Agent activity history

The Agent profile Activity tab is a day-grouped event log of turns, newest first, with an overview
strip per day. Rules that carry meaning:

- A turn is titled by its trigger: the first line of the waking message with its Chat as context
  (`#product`, or `DM`, never the peer's name), or the kind of typed work (`Reminder`).
- When the trigger is private, unrecorded, or unreadable to the viewer, the title is what the turn
  did, from the exact operation counts and message count (`Edited 3 files · read 4 · sent 1
  message`). No actions and no messages reads `Stayed quiet` when completed and `Ended before any
  action` otherwise.
- Consecutive failed turns with the same failure kind and trigger fold into one row with a count.
- A running turn takes its trigger from the page's `runTriggers` or `agent.runTrigger`.
- Settled outlines come from one batched `agent.executionOutlines` read per day and are never read
  again. Journals load at most three at a time and a settled journal is read once.
- Viewers without execution access see one muted line instead of steps.
- A run the Server resends after a Computer restart keeps its first start and its lost launch's
  totals, so duration and counts cover the whole run.

### Server Activity page

`/s/:slug/activity` is the same log with every Agent's turns interleaved; the Agent tab is that log
filtered to one Agent. With more than one Agent, each turn header names its Agent. An Agent filter
lives in the URL as `?agents=<id>,<id>`. Settled turns page from `agent.serverTurns`. A working
run's steps stream from the live journal for Owners and Admins; other members see its header. All
logs in a window share one gate of at most three outline reads in flight.

### Turn Details

An Agent-authored message stores the real `runId` that produced it. Its Turn Details drawer shows
the turn summary and semantic timeline to anyone who can read the message. Owners and Admins may
also read the synced journal, whether or not the Computer is online.

### Avatar status dots

Agent avatars everywhere render one global status dot: is this Agent working anywhere on the
Server. It is not Chat-scoped and never pulses. DM headers mirror it as text (`Online`, `Working`,
`Offline`, `Stopped`, `Needs attention`). Channel headers do not aggregate Agent status.

### Agent hover preview

Hovering an Agent avatar or reference opens one shared hover card: identity, availability,
effective runtime and model, effort, and activity. While working it shows the run's trigger, the
current step, running sub-agents, and the latest steps. While idle it shows the last two turns.
The card reads Server history only, works while the Computer is offline, and never requests
execution evidence.

## Failure behavior

- History stays readable while the Computer is offline.
- A missing live update falls back to `Working…` while the unsettled turn is known.
- Computer disconnect clears current activity through availability reconciliation and deletes no
  history.
- Classification failure never blocks a turn or tool call.
- Activity transport is best effort during a turn. Settlement records the terminal outcome even if
  intermediate events were lost.

## Non-goals

- Streaming model text or reasoning into activity.
- Guessing intent from tool names, arguments, commands, or output.
- Raw execution evidence in the Inbox or ordinary-member views, except a Task chat's own steps.
- Treating activity as Chat history, typing state, or a promise to reply.
