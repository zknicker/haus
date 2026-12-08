---
summary: Runtime contract after ADR 0057. Each Agent's loop runs in the runner beside the Server, on the Claude Agent SDK or Pi Durable, and its tools run on a Computer as invocations. Every dispatch is keyed by (runId, toolCallId, seq), recorded before it runs, and never runs twice; unknown is terminal. Covers capacity, session kinds, the tool set, the `haus` CLI on the runner, web reach, invocation outcomes, payloads over 1 MiB, inbox delivery, and logins.
read_when:
  - changing where an Agent's loop runs, the runner, its container, its volume, or its credentials
  - changing the Claude Agent SDK or Pi Durable harness, harness pinning, or session reset
  - changing the invocation contract, the Computer result ledger, timeouts, cancellation, output limits, or offline answers
  - changing the Agent's tools (bash, shell, the edit tools, execute, web_fetch, web search) or how the haus CLI runs for an Agent
  - changing how inbox items, notices, steering, or turn reports move between the Server and the runner
  - changing model logins, runner settings, or which models an Agent can use
  - changing runner session kinds (Captain and Task), warm parking, archive resets, or retire
---

# Runtime drivers

[ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md) sets this
contract. An Agent has three parts in three places:

| Part | Where | Owns |
| --- | --- | --- |
| Loop | The runner, beside the Server | The harness session, the turn executor, prompt composition, the inbox store, steering, the `haus` CLI, and `execute` |
| Tools | The Agent's machine, a Computer | `bash` and edit invocations, the result ledger, the `drive/` folder, and agent-browser |
| State | The Server | Everything canonical: chats, inbox items, Drive, invocation records, the Agent's machine, and every id |

The runner never talks to a Computer. Every frame between them passes through the Server, which
owns routing.

## The runner

The runner is the `haus-runner` container in the Server host's Compose project, with the volume
`haus_runner_data` at `/data`. Its code is `apps/runner/`. It ships with the Server from the same
commit, so the two never negotiate a version. In development `bun run dev` runs it as a local
process.

The runner holds `HAUS_SERVER_URL`, `HAUS_RUNNER_TOKEN` (which opens the runner socket and does
nothing else), model logins in memory, and each Agent's harness session under
`/data/agents/<agent-id>/`. It never holds database credentials, Server secrets, MCP credentials,
Computer credentials, or any Server-valid credential beyond a run's. Lint rules stop
`apps/runner/**` importing Server, PostgreSQL, or secrets modules. The container reaches the
Server's runner endpoint and the internet and is denied the database port and private address
ranges; `apps/runner/container/prove-network-deny.sh` proves the deny from inside.

A run's authority is the run credential in its `runner-start` frame: minted by the Server for that
Agent and run, with the Agent API scopes, revoked when the run settles, stops, or fails. Nothing
else in the runner can act as an Agent. The socket is `/runner/attachment`; its first frame is
`runner-hello` with the runner token, compared in constant time.

The volume holds sessions and the dispatch ledger. Rules, memory, and skills are canonical in
Drive. Whatever backs up the Server's database backs up `haus_runner_data` on the same schedule,
and a restore brings both back together. When a restore is impossible, each Agent falls back to a
reset.

### Capacity

The runner runs one turn per Agent at a time (ADR 0011) and many Agents at once.

- A Claude session is its own subprocess. Live Claude processes, running and warm together, are
  capped at `HAUS_RUNNER_MAX_CLAUDE`; warm ones alone at `HAUS_RUNNER_MAX_WARM`.
- A turn that reuses its own warm process needs no new slot. A turn that needs one closes the
  least recently used warm process first; when none is warm it waits first come, first served.
- The SDK's initialize timeout starts only once the turn holds a slot, so a waiting turn never
  times out. A Stop or reset leaves the queue and settles the turn interrupted. The Server shows
  a waiting turn as starting work, and the turn span records `haus.turn.slot_wait_ms`.
- Pi sessions run in the runner process and take no slot.
- The container's memory limit (`apps/server/compose.yml`) is sized so a spike kills the runner,
  not PostgreSQL or the Server.

### Session kinds

The runner hosts Captain sessions and Task sessions
([ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)). Both are
Agents keyed by agent id. The runner never learns product nouns: the Server sends a
`RunnerSessionPolicy` (`packages/haus-api/src/runner-session-policy.ts`) on the Agent's profile
read, `GET /api/agent/profile`, at the start of every turn. It names the warm idle time, whether
the session idle-compacts, its memory file, its rule files, and a Task's own facts. A turn whose
profile read fails parks as a Captain.

- **Parking.** A Task's warm process closes after its `warmIdleMs`; the next turn cold-resumes the
  same native conversation. A Task whose machine is offline at a turn boundary is not dispatched,
  so it holds no slot.
- **Archive is not retire.** Retire bars an agent id for the runner's lifetime and is for deleted
  Agents only. Archiving a Task sends the runner-only reset scope `archive` with the generation
  the archive bumped: the runner closes the process, deletes `/data/agents/<agent-id>/`, and
  refuses any later run from an older generation. Unarchive's newer generation runs normally.
  The Computer gets `task-archive` instead, records the generation, stops that session's open
  invocations and background processes, and cancels any later invocation from an older
  generation before it starts.
- **Access.** The runner never decides access. The Server's invocation gate checks each call
  ([Lifecycle](#lifecycle), [tasks.md](tasks.md#machine-and-model)).
- **On the Computer.** Invocations, ledgers, and working folders key on the agent id. Every
  invocation carries its session generation. The Computer runs one session's invocations
  serially and different sessions' in parallel up to a per-Computer cap.

## Harnesses

Each Agent's model pins its harness:

| Models | Harness | Session store |
| --- | --- | --- |
| Every Claude model | Claude Agent SDK | `CLAUDE_CONFIG_DIR=/data/agents/<agent-id>/claude/` |
| Every other model | Pi Durable | One SQLite file per session under `/data/agents/<agent-id>/pi/` |

`/data/agents/<agent-id>/session.json` records the generation, harness, and native session id.
The session never leaves the volume. Changing the Agent's machine changes where tools run and
nothing about the session. Harness versions are pinned exactly in `apps/runner/package.json`; a
bump is its own change, re-records the replay fixtures, and for Pi checks that existing stores
still open.

**Claude Agent SDK.** Native tools are off except `WebSearch` and `WebFetch`, which run in the
runner. Haus tools are the one in-process MCP server `haus` (`strictMcpConfig`), seen as
`mcp__haus__<name>`. The system prompt is the Haus composed prompt alone, not the `claude_code`
preset. No setting sources load from disk. Busy delivery writes a user message into the live
query, which Claude queues to its next safe boundary. The runner acks a steer once Claude reports
it `queued`. A stop after `queued` both acks the steer and returns its notice. A steer whose
receipt times out stays tracked but is not acked, so the model may see it twice.

**Pi Durable.** Pi's own tools are never installed; Haus tools are Pi custom tools. The system
prompt is the Haus prompt as one untagged section. The harness builds `TurnEvent`s by observing
commits to the conversation. Busy delivery uses Pi's steering queue: a steer counts as delivered
only once Pi places it in history, and an abort returns unplaced steers through
`unconsumedSteers()` for redelivery. A turn left running by a crash is aborted when its store
reopens, not resumed. Provider credentials come from the Server, never from ambient environment
or files.

### Pinning and reset

A model change resets the session (ADR 0011). A change across harnesses is the same reset.

Reset rebuilds from Drive. The next turn starts a fresh session with the composed prompt, the
current rules and `MEMORY.md`, and the pending inbox. There is no constructed briefing; the Agent
reads history itself with `haus message read`. A native session the harness proves unusable
throws `RuntimeResumeRejectedError`; the runner rotates the generation and the Agent cold-starts
once ([Sessions](sessions.md)).

Restart and session reset close the warm process. Full reset and retire also delete the Agent's
directory. The runner records the last applied generation outside that directory. A reset applies
only when its generation is newer, aborts a turn from an older generation, and refuses queued runs
it replaced. `runner-start` carries `sessionResetKind`, so a reset missed while the runner was
offline still lands on the next run.

## Turns

A `RuntimeDriverFactory` binds a harness to one turn's launch facts. `openSession` resumes or
starts fresh; only a proven-unusable resume throws `RuntimeResumeRejectedError`.
`bootstrapFingerprint` hashes the harness version and launch options, and drift parks and
restarts a resumed session. The event vocabulary is `TurnEvent` in the runner; a machine tool's
`tool-result` carries its invocation outcome, so `offline` and `unknown` show as themselves.
`providerExecuted` marks provider-hosted web tools.

### Instructions

The runner composes each turn's instructions from the Server's current Drive revisions, read with
the run credential, never from a machine. The prompt text, inbox formatters, and memory block live
in `@haus/agent-prompt`. Instructions are launch state: a change replaces the prompt on the
session's next turn and keeps the conversation ([Sessions](sessions.md#instruction-updates)).

Rule layers ride the turn input, broadest first: `haus/AGENTS.md`, the home Project's
`projects/<key>/AGENTS.md`, then the policy's own rule files. An absent file is no layer. A fresh
session receives every present layer. A resumed session receives a layer only when its digest
differs from the session's receipt, and a layer that disappeared is announced once as deleted.
Rule and memory receipts advance after a completed turn, hold after an interrupted one, and reset
after a compacted one. A layer the runner could not read keeps its receipt.

Skills are listed by name and description from `agents/<handle>/skills/*/SKILL.md`; the Agent
opens one with `haus skill view`. When Server seeding updated a managed skill the Agent had not
edited, the next turn carries the update notice. Pending notices are Server state, so a reset
cannot drop them. The runner acknowledges only the releases it announced after a completed turn,
so an interrupted turn carries the notice again.

### Execution journal

Each run writes an execution journal
([ADR 0048](../docs/adr/0048-execution-journals-sync-to-the-server.md)) from its `TurnEvent`
stream and uploads it over the runner socket while it runs. On every connect the runner resends
each unacknowledged run younger than 30 days. The Server stores a frame only for a run it minted a
run credential for. Run credentials and the runner's secret-named values are redacted.

When the dispatch ledger recovers a dispatch as `unknown`, the runner journals that tool call as
failed with outcome `unknown` and settles the journal.

### Idle compaction

Idle compaction runs only on Claude sessions; Pi has none.

- **Gate.** The setting is per Server. `runner-runtime-settings` lists the Servers with it on and
  is sent on every attach and change, in order. Nothing compacts before the first frame.
- **Arming.** A parked session arms one timer at 90 percent of the way to the end of the one-hour
  prompt cache. Nothing arms when the setting is off, before the first request, when the last
  request did not write the one-hour cache, or when the pool would close the session first.
- **Skips.** At fire time it skips, and logs, when the timer is over a minute late, a newer request
  moved the session, the prompt is under the minimum, the plan is near its limit, the session
  holds background work, or the Agent has a run queued or running.
- **Run.** The runner sends `/compact` on the parked session. A compaction that outlasts 10
  minutes ends its session, and the next turn resumes cold.
- **Races.** One compaction per Agent at a time. A turn waits for a running compaction but honors
  its own Stop. Reset, restart, retire, eviction, and shutdown close the session and cancel its
  timer.
- **Receipts and record.** A compaction resets the memory and rule receipts. Its cost is the
  difference in the process's cumulative usage. The runner journals it and sends
  `agent-idle-compaction`; the Server records it as a completed turn so Usage counts it, and a
  resend changes nothing.

## The Agent's tools

| Model family | Machine tools | Runner tools |
| --- | --- | --- |
| Claude | `bash`, `str_replace_based_edit_tool`, `process_read`, `process_kill` | `execute`, `subagent`, `WebSearch`, `WebFetch` |
| GPT | `shell`, `apply_patch`, `view_image`, `process_read`, `process_kill` | `execute`, `subagent`, `web_fetch`, web search |
| Every other Pi model | `bash`, `str_replace_based_edit_tool`, `process_read`, `process_kill` | `execute`, `subagent`, `web_fetch`, web search |

`subagent` runs a helper session on the runner with the Agent's own model and tools and returns
its answer to the tool call (`apps/runner/src/subagent/`). It is bounded in time, may run only
read-only `haus` commands, and cannot start another subagent. Durable parallel work goes to
[Tasks](tasks.md).

Each machine tool keeps the input shape its models are trained on: Claude Code's Bash, Anthropic's
text editor, and Codex's `shell` and `apply_patch`. Each also takes an optional `computer`, a
Computer id or name. Without it the call runs on the Agent's home machine, and nothing stays
switched between calls. Only the Server resolves it.

- Every call starts in `<agent-root>/workspace` with no cwd or environment carried over, under
  `/bin/bash -c` in its own process group.
- `apply_patch` checks every hunk before any write, so a refused patch changes nothing. It refuses
  Add File or Move to over an existing file, and commits every destination before removing a
  source.
- `shell` quotes its argv into one `bash` command. For a `bash -c` style wrapper, the lone-`haus`
  check reads the inner script.
- `view` returns an image file as an image and a PDF (recognized by its `%PDF-` bytes) as
  extracted text plus page images. The runner extracts and renders PDFs; the Computer carries no
  image or PDF library. Limits are `pdfLimits` and `maxImagePixels` in `apps/runner/src/tools/`.
- Ported tool code keeps its upstream license and a `PROVENANCE.md` mapping each file to its
  upstream path and commit.

### `haus` runs on the runner

The `haus` CLI never needs the machine. When a `bash` or `shell` command is exactly one `haus`
invocation, the runner runs it against the Server with the run credential, so an Agent can talk
while its machine is offline.

- A lone invocation is one simple command whose program is `haus` and whose words are literal
  after quote removal. Its stdin may be a quoted heredoc, an unquoted heredoc with no `$` or
  backquote, or a literal here-string.
- A command with `haus` anywhere else is refused before dispatch with `Code: HAUS_NOT_ALONE`.
- A command without `haus` goes to the machine as an invocation.
- A `haus` flag that names a machine path reads or writes it through a `file-read` or
  `file-write` invocation on the Computer the enclosing call targets. The command table in
  `apps/runner/src/haus/command-access.ts` classifies every CLI command as Server-only,
  machine-path, or refused; an unknown command is refused with `Code: UNKNOWN_HAUS_COMMAND`.
- A `haus` argument never resolves against the runner's disk. The CLI child runs in a fresh
  per-call directory with an empty `HOME`, against a loopback proxy that holds the run credential
  and adds `Haus-Dispatch-Id`.
- A webhook secret written by `--output` crosses the Server once, inside the invocation, and is
  never stored in an invocation record or the journal.

### `execute`

`execute` runs on the runner ([MCP](mcp.md#agent-execution)). Its catalog holds only the Agent's
granted Server MCP tools. `browser` (agent-browser) and `desktop` (agent-desktop,
[Computer use](computer-use.md)) are top-level runner tools, each call one invocation of its kind;
`execute` refuses both names (`topLevelMachineTools` in `apps/runner/src/tools/execute-tool.ts`).

### Web reach

Web tools run on the runner and reach the internet, never the machine. Claude Agents keep the
SDK's `WebSearch` and `WebFetch`. Pi Agents get `web_fetch` and web search.

`web_fetch` returns one `http` or `https` page, without a prompt. Before each hop it refuses any
address that is not public, then connects only to the address it vetted, so a host that rebinds
cannot redirect the connection. It caps redirects, body size, and time, turns HTML into Markdown,
and describes a non-text body without its bytes. The container's network deny stays the primary
guard.

Search always goes through the model's own connection; Haus holds no search key. The ChatGPT plan,
xAI, and OpenRouter host search inside the model's request. Google gets a `web_search` tool that
makes one grounded request to the Agent's own model, because Pi's Gemini adapter cannot carry
hosted tool parts. Search is a per-connection setting, on by default
([Model connections](model-connections.md)), and part of the Pi launch fingerprint. A Pi Agent
without search keeps a `web_search` tool that says search is not configured.

Searches reach the turn's events as `providerExecuted` tool calls, never the message. An Agent
cites a page as a Markdown link
([ADR 0061](../docs/adr/0061-citations-are-markdown-links.md)). A request that ends in an error
or a stop drops its searches, so a retry or a stopped turn never reports them later.

### Removed capabilities

- The SDK's native `Task`/`Agent` sub-agents and their background wakes. The runner's `subagent`
  tool replaces them.
- Background shells. Work longer than an invocation's timeout runs as a background process
  ([tasks.md](tasks.md#long-work-and-the-desktop)).
- Codex native image generation. Agents use `haus image`
  ([Image generation](image-generation.md)).
- Grok Build and the Computer-hosted runtimes. Grok models run on Pi Durable through xAI.

PDFs reach GPT Agents only through shell tools, because they have `view_image`, not `view`. A Pi
compaction outside a Haus turn has no observer, so its receipts do not reset.

## Dispatches

A dispatch is one action a tool call takes outside the model: a machine invocation, an Agent API
request from a `haus` command, or a Server MCP call from `execute`. Its id is
`(runId, toolCallId, seq)`, where `seq` counts the tool call's dispatches from 0. Every dispatch
is recorded as accepted before it runs and never runs twice.

### Runner ledger

The runner writes a dispatch `accepted` and syncs it to disk before it sends the request, then
writes the outcome. A finished record is pruned 24 hours after its run settles; a run with no
recorded settle time keeps every record.

A runner that starts with records still `accepted` marks each `unknown`, journals it, and never
sends it again. A run it finds still `accepted` is never relaunched: when the Server resends its
start, the runner settles it failed with `runner-crashed`. A settled run reports
`outputProduced` when it sent a message or dispatched anything, so the Server does not requeue
work whose effects may exist; a failed run with neither requeues its inbox. The next turn names
the tool calls left `unknown`, once, so the model checks their effects instead of replaying.

### Agent API requests

Every runner request to `/api/agent/*` carries `Haus-Dispatch-Id: <runId>:<toolCallId>:<seq>`.
One layer over every mutating route records the dispatch before the route runs and stores the
response after.

- A repeat of a stored id returns the stored response and changes nothing.
- A repeat while the first is in flight waits for it.
- The same id with a different body is refused with `IDEMPOTENCY_KEY_REUSED`.
- An id left `accepted` by a Server crash turns `unknown` and answers
  `DISPATCH_OUTCOME_UNKNOWN`; the route never runs again.
- The header's run must be the credential's run. Read routes ignore it.

Routes with their own keys (a message `nonce`, a reminder `commandId`) keep them, and the runner
derives them from the dispatch id.

### MCP calls

A `tools.call` to a Server MCP tool carries its dispatch id. The Server records it before it
contacts upstream. A repeat returns the stored result, waits for one in flight, or answers
`unknown` when the first attempt never finished. A lost answer is never retried upstream.

## Invocations

Every machine tool call is one invocation: each `bash`, edit, `browser`, or `desktop` call, and
each machine path a `haus` command names. Operation kinds, default timeouts, and
maximum timeouts are in `packages/haus-api/src/agent-invocations.ts`. A timeout above the maximum
is clamped, the result says so, and the Computer clamps it again.

### Lifecycle

1. **Request.** The runner records the dispatch, then sends `invocation-request` with the
   dispatch key, the operation, and the call's `computer`. A resend of the key returns the same
   invocation: a settled one answers its outcome again without output, and one in flight answers
   once.
2. **Route.** The Server mints the invocation id and resolves the target: the named Computer, or
   the home machine when none is named. It never falls back to the home. Before it records the
   row it runs the gate ([Computer use](computer-use.md#the-gate)): `not-found`, `no-access`, the
   computer-use causes for `desktop`, then `offline`. A refusal is recorded `finished`, answered
   at once with the same text on every replay, and nothing is sent. A text result from a Computer
   other than the home starts with `[Ran on <name>]`.
3. **Send.** The Server records `sent`, then sends `invoke` with the clamped timeout and
   `notAfter`. A send the socket refuses settles `offline`.
4. **Accept.** A known id answers with what the Computer's ledger holds and never runs again. A
   new id is written `accepted` and synced to disk before `invoke-accepted` and the start.
5. **Run.** One session's invocations run one at a time, in arrival order, after any Drive pull in
   progress for that Agent.
6. **Result.** The Computer writes the result to its ledger, then sends `invoke-result`. The
   Server records it, answers the runner, and acknowledges with `invoke-result-ack`. The Computer
   resends every unacknowledged result on each connect.

### Outcomes

| Outcome | Meaning | The model sees |
| --- | --- | --- |
| `completed` | The operation finished. A non-zero exit is `completed` with its code. | The output and exit code |
| `failed` | The operation refused its input and changed nothing. | The refusal |
| `timed-out` | The timeout fired and the process group was killed. | The partial output and the timeout |
| `cancelled` | Stop or abort killed it, or its start deadline passed first. | The partial output |
| `unknown` | Possibly accepted, with no result inside the grace. | It may have run; check its effects first |
| `offline` | The Server never sent `invoke`. Nothing ran. | The machine is offline; `haus` and `execute` still work |

The outcome text rides the tool result, never the prompt.

- **Never twice.** No layer reruns an invocation. A Computer that starts with `accepted` entries
  marks each `unknown`. The Server resends `invoke` only for an id with no recorded acceptance,
  and the Computer's ledger answers any id it has seen. Running a command again is a new tool
  call.
- **Unknown is terminal.** Once the Server records `unknown`, no path sends that `invoke` again,
  and pending resends are dropped. A late `invoke-result` is recorded in the `late_*` columns and
  acknowledged, but never reaches the model or changes the outcome it saw.
- **Grace.** Each invocation gets its timeout plus `invocationGraceMs`, timed by the Server from
  the send. The Server decides `unknown` and the runner relays it. PostgreSQL decides every race
  between a result and the grace. A dropped socket neither shortens nor extends the window.
- **No start after unknown.** `invoke` carries `notAfter`, the request time plus timeout plus
  grace. The Computer checks it immediately before it starts the operation, after every queue and
  hold, and a late call settles `cancelled` with "Cancelled before it started." When the grace
  fires, the Server also sends `invoke-cancel` with `dropIfNotStarted`. A Server that starts turns
  every `sent` or `accepted` invocation `unknown`.
- **Runner backstop.** A dropped runner socket abandons nothing; a resent start only
  re-acknowledges a running run. Each open invocation resolves `unknown` on the runner at its
  timeout plus grace plus `invocationRunnerMarginMs`, so no tool call waits forever.

### Cancellation

Stop, a fatal turn event, or the no-progress deadline (15 minutes with no turn event) makes the
runner cancel each open invocation of the run. The Computer sends `SIGTERM` to the process group,
then `SIGKILL` after five seconds, and reports `cancelled` with output so far. A cancel for a
queued call removes it. A timeout kills the group at once. On reconnect the Server cancels every
open invocation whose run has settled. When the shell exits, the Computer kills what remains of
its process group, so a `&` job never outlives its invocation. A process that leaves the group
with `setsid` survives untracked. Payload transfers run under the invocation's abort signal.

### Output limits

- Output to the model is the last 2,000 lines or 50 KiB, with a line naming what was cut. The full
  output stays on the machine at `agents/<agent-id>/runtime/invocations/<invocation-id>.log` for
  seven days, and the result names that path.
- `view` returns the first 2,000 lines or 50 KiB of text and names the `view_range` to continue.
- `file-read` returns raw bytes up to `maxBytes`, because it feeds `haus` commands.
- Every frame stays under 1 MiB.

### Large payloads

Bytes that would push a frame past 1 MiB never ride a frame. They move through the streamed
attachment upload, and the frame carries `{ kind: 'attachment', attachmentId, mediaType,
sizeBytes, sha256 }`. Bytes up to 700 KiB ride the frame as base64.

- **Machine to runner.** The Computer uploads a large result under the invocation id
  (`PUT /computer/invocations/:invocationId/payloads`), then sends the reference. The runner reads
  it with `GET /api/agent/invocation-payloads/:attachmentId` and swaps every reference for its
  bytes before a tool sees the result. The invocation stays open until the read finishes.
- **Runner to machine.** The runner uploads first
  (`PUT /api/agent/invocation-payloads?toolCallId=<id>&seq=<n>`), bound to the dispatch key. The
  dispatch is already recorded, so the upload is its first effect and never repeats; a second
  upload for one key answers 409. A failed upload settles the dispatch `failed` with no request
  sent. The router binds the upload to the invocation it mints; a reference to another run's, tool
  call's, or Agent's upload binds nothing, and the Computer's download answers 404.
- Both sides check digest and size. A download that fails is the invocation's `failed` outcome,
  with nothing written.
- A payload belongs to its invocation and run alone. `GET /api/agent/attachments/:id` answers 404
  for it, and no Agent or App route can attach it. Payload bytes expire with the invocation
  record.

### Ledgers and records

The Computer's ledger is `agents/<agent-id>/runtime/invocations/`, one JSON file per invocation
written by atomic replace. It keeps the result frame so a restarted Computer can resend it, never
the operation or its payload, so a webhook secret never reaches disk. Acknowledged records are
pruned after 24 hours.

The Server's `agent_invocations` row is routing and evidence with no payload or output, unique by
Agent and dispatch key. Its states are `sent`, `accepted`, `finished`, and `unknown`; `unknown`
is terminal. The execution journal remains the record of what the model saw. Records, payloads,
and unbound uploads are deleted after the journal's 30-day window.

## Inbox delivery

The Server delivers inbox items to the runner with `start` and `notice` down and `ack`,
`notice-ack`, and `turn` up. Inbox states keep their meaning with "runner" for "Computer"
([inbox](inbox.md)). A start reaches the runner whether or not the Agent's machine is online; the
Server routes it by Agent alone.

### Drive folder

Only a Captain has a `drive/` folder; a Task gets no Drive frame
([drive-folder.md](drive-folder.md#one-folder-per-writer)). When a Captain's run starts and its
machine is online, the Server sends `drive-pull` to that Computer, and invocations wait for it.
When the run settles, the Server sends `drive-push`. A machine offline at either moment catches up
on its next pull or push. On reconnect the Server sends `drive-pull` for an active run, or
`drive-push` for the last settled run whose push has not closed, before any other frame. The
Computer runs each sync under the Agent's folder lock with a short-lived `drive-sync` credential,
and invocations for that Agent take the same lock, so a tool never sees a half-pulled folder.
Settling a run does not revoke a `drive-sync` credential, so its push completes.

## Logins

Model logins are model connections held encrypted by the Server
([model-connections.md](model-connections.md)). The Server names each run's connection in
`runner-start` and sends the runner every connection over its socket; the runner keeps them in
memory only. It runs ChatGPT and SuperGrok device-code sign-ins and sends refreshed tokens back. A
login that fails mid-turn is a fatal `session-failure` of category `access` and marks the
connection failed.

`runner-inventory` reports the harnesses and the model catalog (curated in
`apps/runner/src/model-catalog.ts`) in the Computer inventory's shape. The Server validates an
Agent's runtime, model, and effort against the last reported catalog. A model whose provider has
no connection is still accepted, and its turns fail with the connection message until one is
added. An Agent that creates another passes on its own model; when the catalog no longer offers
it, the new Agent takes the first catalog model from the same provider, and the Server logs the
mapping.

## Protocol

Frame schemas live in `packages/haus-api` (`agent-invocations.ts`, `agent-drive-sync.ts`, and the
command schemas), and the version in `packages/haus-api/computer-protocol.json`. An older Computer
attaches update-required. Computers keep invocations and their ledger, `drive/` folders,
agent-browser and Browser settings, reminder scripts, host skill discovery, and updates; nothing
on a Computer owns Agent session state. The runner protocol has no version, since the runner ships
with the Server.
