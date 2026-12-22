---
summary: Agent activity — Server-persisted semantic work history, the live current-activity projection on the Inbox, avatar status dots, and detailed execution journals the Computer syncs to the Server.
read_when:
  - changing Agent activity events, presence dots, or the Inbox's live Agent rows
  - changing the Agent profile Activity tab, the Server Activity page, or Turn Details drawer
  - changing Computer tool observation or the Server/Computer execution-evidence boundary
---

# Agent Activity

Agent activity answers two related questions without turning execution into Chat content:

- **What is happening now?** The Inbox's live Agent rows and status dots project current
  unsettled work.
- **What happened before?** Agent activity history is a durable chronological list of summarized
  execution events.

Activity is Agent-scoped because one Agent owns one global session and one turn may work across
several Chats. It carries a `runId`, never claims that one Chat owns the turn, and never enters the
Chat transcript.

## Semantic catalog

The public catalog is intentionally small. Copy is centralized and rendered with an ellipsis while
the category is current.

| Category | Current label | Evidence |
| --- | --- | --- |
| `starting_work` | `Starting work…` | Server admits a turn to its assigned Computer |
| `checking_messages` | `Checking messages…` | A structured Haus message check/read/search boundary runs |
| `received_message` | `Received a new message…` | Server consumes a notice-ack that marks new queued work noticed by the run |
| `thinking` | `Thinking…` | Runtime reasoning starts; text stays out of Activity |
| `compacting` | `Compacting context…` | The runtime compacts the session while the turn waits, or the turn waits for a running idle compaction |
| `updating_instructions` | `Updating instructions…` | A managed instruction or factory-managed skill refresh runs |
| `browsing` | `Browsing…` | A known Browser capability runs |
| `searching_web` | `Searching the web…` | A known provider or Haus web-search capability runs |
| `reading_files` | `Reading files…` | A known file-read capability runs |
| `editing_files` | `Editing files…` | A known file-write/edit capability runs |
| `running_command` | `Running a command…` | A known shell/process capability runs |
| `using_tool` | `Using a tool…` or `Using <safe name>…` | A known safe tool identity has no narrower category |
| `delegating` | `Running a sub-agent…` (past: `Ran a sub-agent`) | A runtime sub-agent tool runs (Claude Code `Agent`, listed as `Task` in older inits) |
| `sending_message` | `Sending a message…` | Server begins the canonical Agent message-send boundary |
| `working` | `Working…` | No narrower truthful category is current |

Completed, failed, and interrupted phases appear in history with past-tense copy. Current
activity never adds a synthetic `Finished` row; the Agent leaves it when its turn settles.

`received_message` is Server-owned history rather than work. The Server writes one completed event
when it consumes a Computer notice-ack that marks queued work newly noticed by the accepted run; an
ack naming only work the run already noticed, or a run that is no longer accepted, writes none. It
never becomes the current activity label and never counts as a turn operation.

`delegating` covers only the parent sub-agent call. The sub-agent's own tool calls never open
activity and never become thoughts; they are execution-journal evidence nested under the parent
call. A settled turn counts each sub-agent once under the `delegating` operation category, so a
delegation-heavy turn does not read as idle.

Turn operation counts also have two turn-only categories, `generating_image` and
`generating_video`: a runtime-native image or video tool (`generated-images.ts`) opens ordinary
`using_tool` activity while it runs but counts as the media it makes, because that media is usually
what the human asked for. Neither is a live activity category.

## Mapping evidence to activity

Mapping is conservative and versioned. Prefer a less-specific truthful category over a specific
inference.

1. **Haus product boundaries** map directly. Message checks come from the structured local proxy;
   sends and turn lifecycle come from Server write boundaries.
2. **Known tools** map through an explicit registry owned by the Computer activity projector.
   Provider-specific Codex, Claude, and Grok Build identities have fixture-backed mappings. Haus-owned
   host tools declare their category at registration. The Codex driver names each app-server item
   kind as a builtin: a command is `bash`, a patch is `apply_patch` (`editing_files`), and context
   compaction is the reserved `compaction`. A provider-executed builtin whose input fails its schema
   keeps that builtin's category. The one exception is a file read Codex parsed out of a shell
   command: the driver sends the file first as a `tool-read-location` event and the call as an
   input-less shell call, so the projector records `reading_files`, journaling a `read` step of the
   workspace-relative file.
   The one command the projector reads is the `haus` CLI's own: a shell call whose whole command
   is one `haus …` invocation (an absolute path to the shim, leading `env`/`NAME=value`
   assignments, a runtime's `sh -c` wrapper, or a trailing heredoc body allowed) opens no activity
   at all. Its semantic work is already projected at the product boundary — the
   structured proxy reports message checks and the Server reports sends — and task, profile, and
   inbox calls are the Agent's bookkeeping, not work; counting the shell call too would double
   message checks and message counts. A compound command (`haus … && curl …`) stays
   `running_command`. The command text never enters Activity; a non-`haus` command may cross only
   as the scrubbed description of an action thought (ADR 0036), and a `haus` call never does.
3. **Unknown and MCP tools** default to `using_tool`. Their names, descriptions, and inputs are not
   parsed for intent. A tool named `search` does not prove web search; `cat` inside a shell command
   does not turn a shell event into file reading. The `haus` CLI exception above is the only
   command recognized.
4. **Driver-synthesized runtime events** arrive as reserved provider-executed tool calls:
   `fileChange` maps to `editing_files`, so a runtime whose only file-edit evidence is a file-change
   event still reports file work. A `fileChange` the driver tags with an already-seen tool call
   (`sourceToolCallId`) is that call's edit, not a second one: the source call (Codex's `apply_patch`) keeps
   the edit's single activity, and a source step with no input of its own takes the first file's
   name and path. A multi-file patch journals each further file as its own step without opening
   more activity. `compaction` maps to `compacting`, so a turn that waits on it says so.
   Compaction is runtime bookkeeping rather than agent work, so it is never a turn operation or a
   thought. It still lands in the execution journal. Both
   names stay generic when the call is not provider-executed, so a host or MCP tool cannot claim them.

An optional tool label crosses only when it is a canonical Haus-controlled display identity.
Unknown native or third-party names remain Computer-local and render `Using a tool…`.

## Event contract

Server and Computer produce the same narrow event shape:

```ts
type AgentActivityEvent = {
  id: string
  serverId: string
  agentId: string
  runId: string
  position: number
  producer: "server" | "computer"
  producerId: string
  producerSequence: number
  category: AgentActivityCategory
  phase: "started" | "completed" | "failed" | "interrupted"
  occurredAt: string
  toolRef?: string
  operationId?: string // /^[0-9a-f]{16,64}$/
}
```

`operationId` is an opaque Computer-made id that pairs one operation's `started` event with its
settlement. Computer derives it by hashing the runtime's tool-call id (the first 32 hex characters
of its SHA-256), so the id never reveals provider identifiers. Only `delegating` carries one today.

Each producer assigns a monotonic `producerSequence` within the run. Server validates the currently
assigned Computer and active run, deduplicates `(serverId, agentId, runId, producer,
producerId, producerSequence)`, assigns the next run-local `position` while holding the owning
  delivery/turn lock, persists the event, then broadcasts it when the run is eligible for the
  current projection. `position` is the only presentation order within a run; the Server's recorded
  run start preserves cross-Agent turn ordering. Producer timestamps never resolve event ordering.
  Server-originated lifecycle events use their own producer identity and the same ordered journal
  without pretending they came from the runtime.

The hosted Server API exposes this journal through `agent.activityHistory`, the unsettled-run
`agent.activeActivity` snapshot, and one Server-scoped `agent.onActivity` subscription. Current
activity includes only an active run after the assigned Computer's acceptance ack; a dispatched
but unaccepted run remains durable history without entering the current projection. History pages
use a run-local `{ runId, position }` cursor; the legacy compact `agent.activity` turn summary
remains a separate compatibility read.

The current-activity snapshot adds `runStartedAt` to each projected event. It preserves the
Server's `starting_work` timestamp across every step in the same run; it is null when that
start evidence is absent. Live App projections retain the same timestamp, and snapshot recovery
restores it after reload or reconnect. Journal and subscription events retain their original shape.
The Inbox uses this timestamp for a locally ticking, second-resolution total-turn clock.

The same projection also keeps `activeDelegations: { operationId, startedAt }[]`, the run's
sub-agents that started and have not settled, oldest first and at most 16; the field is omitted
when none run. A `delegating` start adds its `operationId`, any settlement removes it, and the
Server's terminal turn event clears the row. While a sub-agent still runs, a settled step falls
back to `delegating` rather than `Working…`. It is enough to show "N sub-agents running" with an
elapsed clock without any model-authored text; sub-agent labels stay in the execution journal.

Heartbeats and repeated identical current states are not persisted. Short adjacent events may be
coalesced for live presentation, but every meaningful transition remains available in history.

Activity events never contain reasoning text, model narration, draft messages, URLs, search terms,
paths, commands, tool inputs or outputs, authorization data, or private file contents.

### Background sub-agents

A Claude Code background sub-agent outlives the run that started it (specs/runtime-drivers.md
"Background work"), so it cannot live in the run-scoped projection: once the run settles the
Agent is idle while the sub-agent still works. The Agent record carries it instead:
`Agent.backgroundSubagents`, the count of sub-agents its Computer last reported running past
their turn, zero while that Computer is offline. The Computer sends `agent-background-work`
(per-Agent counts) when a count changes and for every hosted Agent on each connect, so a
restarted Computer clears what its processes took with them; the Server stores it on
`agents.effective_background_subagents` and announces `agent.updated` only on change, which
already invalidates `agent.get`. The App's Agent hover card states it after availability
(`Online · 2 sub-agents running`). Background shells are not counted there, and the same
report's task count (shells included) is not stored: the hold it served retired with
heartbeats (ADR 0052). In the execution journal a
background sub-agent (`task_started` with `is_backgrounded`) is marked `backgrounded`: neither
its launch call's result nor its turn's end settles it, so a completion within the run settles it
with the real outcome and otherwise it stays `running` there. The turn trace reads such a row as
`Started background sub-agent` with the launch call's status. Its later outcome reaches the Agent
in another turn, not this run's journal.

## Computer projection and execution journal

One runtime `TurnEvent` fans into two deliberately separate products:

```text
Runtime tool call/result
  -> Computer execution journal (detailed) -> redacted journal sync -> Server execution journal
  -> Computer activity projector (semantic) -> Server activity journal
```

The **Agent execution journal** is keyed by `runId` and retains tool-call ids, exact observed tool
identity, inputs, outputs, errors, timings, and the turn's model reasoning blocks. A runtime
sub-agent's tool calls are journal tools whose `parentToolCallId` names the delegating call, and
that call carries a `subagent` record (label, sub-agent type, status, timings, token and tool-use
totals, latest progress line); see [Agents API](../docs/api/agents.md). Claude Code reports both
only through its stream messages (`task_*` system messages and the sub-agent's messages tagged with
`parent_tool_use_id`), which the projector maps in `subagent-steps.ts`. A sub-agent the turn's
interruption or end leaves running is settled `interrupted`. A tool's timing
runs from the observed tool call to its result, so a step spans the runtime's real start and
completion. Tool payloads are
read from the `tool-result` event's `output` field, and a failed call keeps the `tool-error` the
runtime reported rather than a synthetic stream failure. Reasoning is stored per block id with its
start and end timestamps, capped at 64,000 characters per block and 1,000 blocks per turn
(`truncated: true` marks a clipped block, and Computer stops opening blocks at the ceiling so an
over-long turn cannot cost the whole journal its parse);
deltas buffer in memory and reach disk at the next tool boundary, block end, or turn finish, so an
interrupted turn keeps its partial text. Journals written before reasoning capture still load.

On disk a run is either a live log or a settled snapshot, never both. While the turn runs, the
Computer owns `<runId>.ndjson`: an append-only record log opened with the state the turn resumed
from, then one small record per mutation (tool call, tool result, reasoning start/append/end,
interruption, finish). Finishing writes the consolidated `<runId>.json` atomically and drops the
log, so a settled run costs one write rather than a full rewrite per tool call. Readers prefer the
snapshot and otherwise replay the log, which is how a still-running turn and one a crash left open
are both served; a torn trailing record from a partial append is ignored. Every string a tool
input, output, or error carries is capped at 256,000 characters per leaf — nested, so a
`{ stdout, stderr }` payload keeps its shape with each field clipped — and a clipped string ends
with `…[truncated N more characters]`. Reasoning text keeps its own 64,000-character cap.

The Computer syncs each run's journal to the Server while the run is written, and the Server is the
only place anyone reads it ([ADR 0048](../docs/adr/0048-execution-journals-sync-to-the-server.md)).
The Server never asks a Computer for evidence. Each durable journal write leaves as
`agent-execution-journal-records` frames (at most 1 MiB and 2,000 records each) under a per-run
sequence that only grows; an `open` record (the run's state, then one record per tool and reasoning
block) replaces everything before it, so a resumed or resent run never mixes with an older copy.
The Server checks that the Agent is assigned to the uploading Computer, stores the records
idempotently in `agent_execution_journal_records`, answers each frame with an
`agent-execution-journal-ack`, and announces `agent.onExecutionJournal` to open views at most once a
second per run. `agent.executionJournal` replays the stored records into the served journal; a run
with nothing stored reads `{ status: 'missing' }`. A settled run's outline is computed on the
Computer and stored beside it, so `agent.executionOutlines` is one Postgres read.

Before upload the Computer redacts every record: exact values of the attachment credential, secret-
named environment variables, and the Agent's proxy token; token-shaped strings; bearer and basic
credentials, URL userinfo, and secret query parameters; secret-named JSON keys, assignments, flags,
and headers. Absolute paths become `<workspace>/…` or `~/…`. Strings PostgreSQL `jsonb` rejects
(NUL, lone surrogates) are stripped. A record too large for one frame is clipped string by string,
then reduced to its identity.

The on-disk journal is the outbox. Unacknowledged frames resend after every reconnect. A settled run
is marked synced (`<runId>.uploaded` beside its journal) only once the Server stored it; on every
ordinary connect the Computer resends each unmarked journal younger than 30 days whole, newest
first, one run at a time with at most two frames in flight, so live runs keep flowing. This
permanent resend pass covers a daemon restart mid-turn, an offline overflow, a lost final ack, and
a run whose `open` record the uploader never saw; see
[Observability](../docs/internals/observability.md#execution-journal-sync) for confirming a run
landed. A live run whose unacknowledged frames pass 16 MiB while offline drops them and resends whole
once it settles.

Reasoning never reaches the Server activity journal or any Activity event. The thought bubble
([ADR 0036](../docs/adr/0036-agent-thoughts-surface-as-condensed-phrases.md)) is a separate,
volatile `agent-thought` frame carrying a title phrase, a scrubbed reasoning excerpt, or a
scrubbed description of a tool action (with a scrubbed excerpt of a finished command, search,
page, or tool's output) that the Server summarizes and discards; it is not activity.

The Server keeps a run's journal for 30 days after the run started; an hourly sweep deletes older
runs with their records. The Computer's local files are unchanged by that sweep.

## Surfaces

### Current activity

Current activity is the live projection of the Server's Agents with unsettled,
Computer-accepted turns and each one's latest semantic label. The Activity page's **Happening now**
rows render it with the turn clock ([Capy shell](../docs/features/capy-shell.md)), and the sidebar's
Haus mark quickens while any Agent works. There is no sidebar activity strip: which Chat an
Agent is answering is the typing strip above that Chat's composer
([ADR 0035](../docs/adr/0035-chat-engagement-shows-as-typing.md)), not Agent activity.

The projection consumes live events, not the historical query. Reconnect obtains a current
active-activity snapshot before applying later events. A semantic operation's `completed`,
`failed`, or `interrupted` event falls back to `Working…`; a committed Agent message reads
`Finishing up…`; only the Server's terminal turn event removes the Agent. Snapshot and
live-event reconciliation preserves live events that arrive while an older snapshot request
is still in flight.

### Agent activity history

The Agent profile Activity tab reads the durable Server journal newest-first with pagination and
shows it as one full-width event log. The page's trail (`Haus › Tiny › Activity`) names it; there
is no section heading. A band pinned to the top of the tab's scroll region holds the day bar —
older/newer day buttons, the day's label, a readout (`12 turns · 13m 12s working · 1 failed`), and
the diagnostic copy action — over an overview strip of that day: every turn a block at its real
time on a dotted lane, idle stretches longer than 12 minutes folded to a broken-axis mark, each
block at least a pointable minimum width, today's axis running to `Now`. The band takes the page
ground and shows a hairline edge only while the log scrolls under it, follows the day with turns
under it as the log scrolls (opening on the newest such day), and below a 42rem log drops the
strip, keeping the day bar. The day buttons step between days with turns. A log with no turns at
all reads `No activity` over an empty lane at the same height. Pointing at a block
lights its turn in the log and names it in the readout; pointing at a turn or step lights its
block and the step's span; pressing a block opens its turn and brings it into view.

Under the band, turns sit under day rows (`Today`, `Yesterday`, `Oct 4`), including the first day.
Every calendar day from today through the oldest loaded turn is accounted for: consecutive days
without turns for the selected Agents fold into one quiet line (`No activity · Dec 3 – Today`), so
the newest work sits near the top. An empty log still shows today. Under each heading,
turns run newest first as collapsible groups divided by hairlines. Rows run edge to edge — hover, linked,
and failure tints included — while text keeps the shell's page gutter. A turn's header is one line
on the log's columns: start time (tabular), a status glyph only when it is news — failed,
interrupted, or still working, with a folded repeat count (`3×`) after the title — then the title
in semibold, truncated to one line, with its place regular-weight and muted, then the duration in a
tabular, non-wrapping column, then the chevron. A completed turn carries no glyph. The title is the
trigger — the first line of the waking message with its Chat as muted context (`#product`, or `DM`
for a direct message, never the peer's name), or the kind of typed work (`Reminder`). Durations use
at most two units with no zero padding (`<1s`, `42s`, `1m 24s`, `6m`, `1h 2m`), and a running
turn's duration ticks live. Consecutive failed turns with the same failure kind and trigger fold
into one row with a count. When the trigger is private, unrecorded, or its message is unreadable to
the viewer, the header is titled, muted, by what the turn did in words, most telling first
(`Edited 3 files · read 4 · sent 1 message`), from the exact Computer-reported totals by semantic
operation category and the exact persisted message count; a noun the previous action named is not
repeated. A turn with no actions and no messages reads `Stayed quiet` when it completed and `Ended
before any action` otherwise. A header whose request came from a Chat the viewer can open reveals,
on hover or keyboard focus, a ghost button back to it (`View in #product`, or `View in DM with
Tiny` naming this Agent, the one place a DM names its peer), at the end of the header's empty
track column (on a narrow log, as an icon at the end of the title), so it covers and fades nothing.

An open turn puts a thin ruler row under its header: the track column only, inert and hidden from
assistive tech, labeling the turn's rounded scale. Its steps follow one depth in on the same
columns, each step's time its offset from the turn's start (`+2.3s`) and its bar on that scale;
the ruler's ticks run down through every step row as gridlines, the 0 line darkest. Reasoning
titles are `Thought` rows like any step. Every step row stays closed until opened, a failed one
included; failure shows as its tint and mark. The newest day's ten latest turns
open on arrival; everything older waits for a click. Journals are read through a queue of at most
three in flight; a settled journal is read once and kept, so collapsing, reopening, or revisiting
costs nothing. The overview draws a closed turn's steps from its execution outline instead: the
day's settled turns are outlined in one batched `agent.executionOutlines` read, a settled outline
is never read again, and a turn whose outline has not synced yet stays a plain block and is read again. Viewers without execution access, and turns with no stored outline, see one
muted line instead of steps. A running turn has not settled into
`agent.turns`, so its row takes its trigger from the `runTriggers` its Activity History page
carries, or through `agent.runTrigger` when it started after that page was read, and is titled
the same way while it works. A message or task trigger quotes its message (`preview`), so no row
reads a message to be titled. These compact totals are part of
the durable turn summary, so a settled row does not depend on every best-effort live activity frame
having arrived. A run the Server resends after a Computer restart keeps its first start and the
totals its lost launch settled (the Computer-local turn ledger), so duration and counts cover the
whole run. Each settled turn also names its trigger — the message, task, reminder, or other inbox
work that woke it — quoting a waking message the reader may see
([Agents API](../docs/api/agents.md#turn-and-delivery-observability)). Silent completion and interruption are explicit. Expanding a turn reveals the
existing granular semantic timeline when retained; repeated heartbeats and raw details never appear.

### Server Activity page

The Server's Activity page (`/s/:slug/activity`, in the sidebar's top menu after Tasks) is the same
event log with every Agent's turns interleaved; an Agent's Activity tab is that log filtered to one
Agent, and reads unchanged. When a log shows more than one Agent, each turn header names its Agent
(avatar and name) after any status glyph, and the overview's hover readout leads with the Agent's
name. The overview keeps one lane with status tones; concurrent turns of different Agents slide
past each other as any neighbours do. A stock multi-select menu at the end of the day bar narrows
the Agents (`All Agents`, one name, or `2 Agents`), kept in the URL as `?agents=<id>,<id>` so a
narrowed view reloads and links; it shows only when the Server has more than one Agent.

Settled turns come a page at a time from `agent.serverTurns` (one request per page, narrowed on
the Server when filtered), refreshed when any Agent's turn settles. A working run comes from the
Server's one current-activity projection, started at its recorded run start; its steps stream
from the live journal for Owners and Admins, and other members see only its header. Turn
titles and journals read as in the Agent tab. Outlines are still one batched
`agent.executionOutlines` read per Agent per day, and every log in a window shares one gate of at
most three outline reads in flight, so a day with many Agents never bursts the Server.

Every Server member may see the summarized history. Complete execution evidence is restricted to
Server Owners and Admins and is stored on the Server for 30 days, with one exception: anyone who
can read a Task's chat may read that Task agent's journal, outlines, and change notices, because
the Task chat shows its run steps inline ([chat-timeline.md](chat-timeline.md#task-run-steps)).
Captain journals stay Owner and Admin only. Agent creation provenance grants no additional access.

This workstream adds no expiry or pruning to Server activity history. Any holistic retention change
belongs to PRD-216.

### Turn Details

An Agent-authored Chat message stores the real `runId` that produced it. Its Turn Details drawer
shows the same turn summary and Server-persisted semantic timeline to members who can access that
message. Owners and Admins may additionally read the run's synced execution journal, whether or
not its Computer is online.

A global turn may touch several private Chats. Ordinary members never receive a Captain's raw
evidence through one Chat message. Opening a Captain chat, Channel, or DM never fetches detailed
evidence until the user explicitly opens Turn Details. A Task chat is the exception: its agent
works only in that chat, so opening it reads the Task's run journals and renders their steps
inline for every reader of the chat.

### Avatar status dots

Agent avatars in the Chat transcript render the same global status dot as Agent avatars in the
sidebar and profile. The dot answers whether that Agent is currently working anywhere on the
Server; it is not Chat-scoped and never pulses.

DM headers mirror global Agent status with concise text such as `Online`, `Working`, `Offline`,
`Stopped`, or `Needs attention`. Channel headers do not aggregate Agent status.

### Agent hover preview

Hovering or focusing an Agent avatar in the Chat transcript or an Agent rich
reference opens one shared HeroUI hover card. It shows the Agent identity and
global availability, current effective runtime and model, reasoning effort,
and its activity. While the Agent works, the run's trigger titles the section as a turn row's
title does, then one live line names the current step, a status line counts running sub-agents,
and a short log lists the run's latest steps. Every length and time in the card sits in one
right-aligned tabular column in the turn-row duration format (`Running a command` … `42s`). The log lists
the run's latest steps: settled steps in past tense, and a start only while it is still running, so
stale `…ing` lines never pile up. While idle, it shows the last two turns, each titled by its
trigger with what it did in words, duration over relative time in the same column, repeated failures folded as in Activity History.
The preview reads Server history and remains useful while Computer is offline;
it never requests detailed execution evidence. Clicking the avatar or
reference still opens the full Agent profile.

## Failure behavior

- Server history remains readable while Computer is offline.
- A missing live activity update falls back to `Working…` while the unsettled turn remains known.
- Computer disconnect clears current activity through Agent availability reconciliation;
  it does not delete durable history.
- Unknown tools stay generic. Classification failure never blocks the turn or tool call.
- Activity transport is best effort during a turn. Settlement must still record the terminal turn
  outcome even if intermediate semantic events were lost.

## Non-goals

- Streaming model text or reasoning into Activity.
- Guessing intent from arbitrary tool names, arguments, commands, or output.
- Showing raw execution evidence in the Inbox or ordinary-member Activity views. (A Task chat's
  own run steps are the one place ordinary members see it.)
- Treating activity as Chat history, typing state, or a promise that the Agent will reply. Typing
  is chat engagement (ADR 0035), derived from delivery visibility rather than activity.
- Defining retention or cleanup policy.
