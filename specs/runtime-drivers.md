---
summary: Normative runtime contract after ADR 0057. Each Agent's loop runs in the runner, a sandboxed Server-side process, on the Claude Agent SDK or Pi Durable, with sessions on the runner's volume. Every dispatch (a machine invocation, a runner-side haus command, an execute MCP call) is keyed by (runId, toolCallId, seq), recorded as accepted before it runs, and never runs twice; unknown is terminal. Machine invocations have fixed outcomes (completed, failed, timed-out, cancelled, unknown, offline), and payloads over 1 MiB move as attachment references. Covers the tool set, the `haus` CLI on the runner, inbox delivery to the runner, logins, the frames that change, and what stays on Computers.
read_when:
  - changing where an Agent's loop runs, the runner, its container, its volume, or its credentials
  - changing the Claude Agent SDK or Pi Durable harness, harness pinning, or session reset
  - changing the invocation contract, the Computer result ledger, timeouts, cancellation, output limits, or offline answers
  - changing the Agent's tools (bash, shell, the edit tools, execute, web_fetch, web search) or how the haus CLI runs for an Agent
  - changing how inbox items, notices, steering, or turn reports move between the Server and the runner
  - changing model logins, runner settings, or which models an Agent can use
  - changing the Computer or runner protocol frames for Agents, drive pulls, or pushes
  - changing runner session kinds (Captain and Task), their policy, admission order, warm parking, archive resets, or retire (ADR 0062)
  - changing how a Task agent's tool calls are gated by its Captain's or starter's Computer access
---

# Runtime drivers

This is the target contract that
[ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md) sets, built
by R2 to R5 of the [program plan](../docs/plans/capy-direction-program.md). Until R4 merges,
Agents still run on Computers as this file described at `cc8a8cd18`
(`git show cc8a8cd18:specs/runtime-drivers.md`).

An Agent has three parts in three places:

| Part | Where | Owns |
| --- | --- | --- |
| Loop | The runner, beside the Server | The harness session, the turn executor, prompt composition, the inbox store, steering, the `haus` CLI, and `execute` |
| Tools | The Agent's machine, a Computer in v1 | `bash` and edit invocations, the result ledger, the `drive/` folder, and agent-browser |
| State | The Server | Everything canonical: chats, inbox items, Drive, invocation records, the Agent's machine setting, and every id |

The runner never talks to a Computer. Every frame between them passes through the Server, which
owns routing.

## The runner

The runner is one process in its own container, `haus-runner`, in the Server host's Compose
project `haus`, with the named volume `haus_runner_data` mounted at `/data`. It is built and
released with the Server from the same commit, so the two differ only during a deploy or after a
rollback, which the runner's hello covers. Its code lives in `apps/runner/`.

What the runner holds:

- `HAUS_SERVER_URL` and `HAUS_RUNNER_TOKEN`. The token opens the runner socket and does nothing
  else.
- Model logins (Logins below).
- Each Agent's harness session under `/data/agents/<agent-id>/`.

What it never holds: database credentials, the Server's own secrets, MCP credentials, Computer
credentials, or any Server-valid credential beyond a run's. Oxlint rules in the repo plugin stop
`apps/runner/**` importing `apps/server/**`, PostgreSQL clients, or Server secrets modules (R3).
The container's network reaches the Server's runner endpoint and the internet, and is denied the
database port and private address ranges. The container entrypoint installs that deny and drops
its capabilities before the runner starts, and `apps/runner/container/prove-network-deny.sh`
proves it from inside the container on the Server host.

A run's authority comes in its start frame: a run credential the Server mints for that Agent and
run, with the Agent API scopes a Computer mints today, revoked when the run settles, stops, or
fails. Its row in `agent_runner_credentials` has no Computer. The start frame on the runner socket
is `runner-start { start, runCredential, reasoningEffort? }`, so the Agent start schema itself is
unchanged. `reasoningEffort` is the effort frozen onto the run, which a Computer learns from
`agent-configure` instead; without it the runner launches at the model's default. The
runner uses the credential for `haus` commands, `execute`, Drive reads, and invocation requests.
Nothing else in the runner can act as an Agent.

The runner socket is `/runner/attachment`. Its first frame is `runner-hello` with the runner
token, which the Server compares in constant time to its own `HAUS_RUNNER_TOKEN`. The
Server delivers every Agent turn to the runner.

A deploy can leave an older runner attached to a newer Server, for minutes or after a rollback. So
the hello also lists what the runner `understands` (`runnerFeatures`), and the Server sends a runner
nothing it did not name:

- Without `turn-cut`, [continuations](#continuing-a-cut-turn) stay queued for a runner that has it.
  One already running goes back to the queue. Every other wake starts as usual.
- Without `invocation-started`, the Server never sends that frame, and a call keeps one window from
  its request: its timeout plus the grace, which is what that runner waits.

A Server ignores hello fields it does not know.

In development, `bun run dev` runs the runner as a local process with the same environment
contract and no container. The Oxlint rules hold the boundary there.

The volume holds sessions and the runner's dispatch ledger. Rules, memory, and skills are
canonical in Drive. The volume is backed up with the Server's data
([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md) decision 2):
whatever backs up the Server's database backs up `haus_runner_data` on the same schedule, and a
restore brings both back together. Today that is the nightly local backup on the Server host
([deploy](../docs/operations/haus-server-deploy.md#backups)), which archives this volume beside the
database dump once the volume exists. Off-machine backup is future work and must include it too.
When a restore is impossible, each Agent falls back to the reset path below.

### Drain

A deploy replaces the runner, and a turn in progress must not die with it. On `SIGTERM` the runner
drains (`apps/runner/src/drain-runner.ts`):

1. It sends `runner-draining` and takes no new start. The Server stops dispatching to it, so new
   work stays queued for the next runner and nothing fails. Running turns keep their socket, tools
   and invocations.
2. Running turns get five minutes (`drainLimitMs`) to finish. A Captain's reply takes about a
   minute, and a turn that opens a pull request about five, caught on average partway through. A
   longer drain finishes few more turns and makes every new message wait behind them.
3. The runner cuts what is left: it cancels open invocations and aborts each turn, which settles
   `interrupted` with the failure kind `update` and code `runner-replaced`. It waits at most 40
   seconds (`cutSettleMs`) for those turns to report.
4. It closes the socket after its last frame and exits. A second `SIGTERM`, or `SIGINT`, skips the
   rest of the drain.

The container's `stop_grace_period` and the deploy's `docker stop` allow 360 seconds, more than the
three steps can take, so Docker kills only a runner that hangs. A runner that reconnects while
draining says so in its hello, before the Server can give it queued work. Two runners never overlap: one writer owns the volume's sessions and ledger.

### Continuing a cut turn

A turn cut by a drain, a runner restart or a crash continues by itself on its own session. The
Server judges the settled run (`apps/server/src/agent-delivery/turn-cut.ts`):

- **It left output.** The Server queues one `turn_cut` inbox item for that run, and the Agent wakes
  with a short text: what cut the turn, that calls with a result already ran and are not run again,
  and that a call without a result may have taken effect. The dedupe key is the run, so one cut
  makes at most one continuation.
- **It left none.** Its original inbox items requeue, as they do for any turn that did nothing.
- **It crashed again and again.** A crash counts as a failure toward the wake pause. The third in a
  row settles `failed`, pauses the Agent and tells the person. A drain is not a failure and never
  counts.
- **A person stopped it.** It never continues, and Stop also retires a continuation still queued.
  A cut reported after the Stop leaves the turn recorded as stopped.
- **Its session is over.** A continuation only makes sense on the session that was cut. When the
  Agent's model or runtime changed during the turn, the turn settles `failed` instead, and its
  pending messages start the new session. A session rotation retires a continuation still queued.

The Server judges a cut and records the turn in the same transaction, under the Server lock, and only
for the run that is still active. The first report of a run decides how it is shown.

Nothing is replayed. The harness reopens the session, and dispatches still `accepted` stay
`unknown`. The App shows the cut turn as paused by a Haus update or restart, not as failed. A
memory tidy is not continued; the next one covers it.

The runner writes an Agent's session record as soon as the harness has stored the session: for
Claude, at the first message that names it; for Pi, once the prompt is submitted. A first turn that
fails or is cut keeps its session.

### Capacity

The runner runs one turn per Agent at a time (ADR 0011) and many Agents at once. It keeps a warm
harness process per Agent for 60 minutes after its last turn, the length of Claude's one-hour
prompt cache, and caps warm processes at `HAUS_RUNNER_MAX_WARM` (default 16), closing the least
recently used idle one first.

Each Claude session is its own subprocess, so the runner also caps live Claude processes, running
and warm together, at `HAUS_RUNNER_MAX_CLAUDE` (default 6). A turn that reuses its own warm
process needs no new slot. A turn that needs a new process and finds every slot held closes the
least recently used warm process first; when none is warm it waits in a first-come queue, and each
process that parks while turns wait is closed in turn to admit the next. The Claude Agent SDK's
30-second initialize timeout starts only once the turn holds a slot, so a waiting turn never times
out; a Stop or reset leaves the queue and settles the turn as interrupted. The Server shows the waiting turn as starting work. The
runner logs each wait, and the turn span carries it as `haus.turn.slot_wait_ms`. Pi sessions run
in the runner process and take no slot.

The production runner container has a 4 GB memory limit (`apps/server/compose.yml`), sized for six
Claude processes, so a spike kills the runner rather than PostgreSQL or the Server.

### Session kinds

Built in step 5 of [ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md),
whose steps 2 to 6 release together.
The runner hosts two kinds of session, a Captain's and a Task's. Both are agents, so every path
below keys on the agent id unchanged (`/data/agents/<agent-id>/`,
`apps/runner/src/turn/agent-sessions.ts`). The runner never learns product nouns: the Server
sends each run's policy in its start frame.

```ts
type RunnerSessionPolicy = {
    kind: 'captain' | 'task';
    warmIdleMs: number; // Captain 60 min; Task 5 min
    idleCompaction: boolean; // Captain true; Task false
    memoryPath: string | null; // agents/<handle>/MEMORY.md; null for a Task
    rulePaths: string[]; // Captain: Haus, home Project, own AGENTS.md; Task: Haus, Project, Captain's WORKER.md
    admission: 'captain' | 'interactive' | 'crew'; // not built yet
};
```

The policy (`packages/haus-api/src/runner-session-policy.ts`) rides the agent's own profile read,
`GET /api/agent/profile` → `{ profile, session }`, which the runner already makes with the run
credential at the start of every turn (`apps/server/src/server-agents/agent-session-policy.ts`).
That keeps it out of `runner-start`, which agent delivery builds. The runner applies it to that
turn's rules and memory, and to the warm process the turn parks; a turn whose profile read fails
parks as a Captain.

**Admission.** Live Claude processes, warm ones included, share one cap (`HAUS_RUNNER_MAX_CLAUDE`,
default 6, from step 0). Before any turn waits, the runner closes warm processes least recently
used first, Task processes before Captain processes. A turn that still cannot get a slot waits,
ordered by `admission`: Captain turns, then `interactive` turns (a person's message started
them), then `crew` turns (a Captain's brief or send started them). A waiting turn moves up one
rank after every 2 minutes it waits, so crew work never starves. Pi sessions run in-process and
take no slot. The Server shows a waiting turn as starting, and the turn's `slotWaitMs` timing is
the signal to move off the mini. `HAUS_RUNNER_MAX_WARM` stays as the cap on parked processes
alone and is never above `HAUS_RUNNER_MAX_CLAUDE`; the config refuses a larger value, and the
default becomes 6.

**Parking.** A Task's warm process closes after `warmIdleMs`; its next turn cold-resumes the same
native conversation. A Task whose Machine is offline at a turn boundary is not dispatched until
the Machine reconnects, so it holds no slot.

**Archive is not retire.** Retire bars an agent id for the runner's lifetime: `announce` adds it to
`retired`, and `enter` refuses every later run (`apps/runner/src/turn/agent-sessions.ts:26-28,61-66`).
Archiving a Task instead sends a new reset scope, `archive`, stamped with the generation the
archive bumped. `apply` closes the process, deletes `/data/agents/<agent-id>/` and advances the
applied generation, as `full` does, and never touches `retired`. `enter` then refuses any run with
an older generation, so a stale dispatch cannot revive the deleted session, and unarchive's newer
generation runs normally. On `runner-hello` the runner reports the agent directories it holds with
their applied generation, and the Server answers the newest reset for each, so an archive missed
while the runner was down still lands. That report is not built yet; meanwhile archive leaves the
agent's `sessionResetKind` at `full`, so the first run of a newer generation deletes the directory
an offline runner kept. Retire stays for deleted agents only. The `archive` scope is runner-only
(`runnerAgentResetCommandSchema`); the Computer gets `task-archive` instead.

**Task access (step 5, amended 2026-12-05).** The runner never decides access. The Server's
invocation gate checks an active Task agent's call against its own Machine or any Shared Computer on
the Server (`apps/server/src/computer-access/agent-access.ts`), at every dispatch and resend. A
Private Computer that is not the Task's Machine, or any call from an archived Task, is refused
`no-access` ([tasks.md](tasks.md#machine-and-model)).

**On the Computer (step 4).** Invocations, the ledger, working folders and worktrees already key on
the agent id, so each Task session gets its own. The runner stamps every `invocation-request` with
its run's session generation and the Server copies it onto `invoke`. The Computer queues
invocations per agent id and generation, so they run serially within one session and in parallel
across sessions, up to a per-Computer cap (default 4), queueing the rest in order; a call waiting
for a slot can still be cancelled. `task-archive { agentId, generation }` records the generation in
the agent's `runtime/session-archive.json`, stops that agent's open invocations and background
processes from older generations, and from then on the Computer cancels any invocation stamped
with an older generation before it starts ("This session was archived, so nothing ran."), across
restarts. Step 4 builds the frame and the Server's `archiveSession`; step 5 sends it at archive and
adds worktree cleanup. Background processes and the desktop lease are in
[tasks.md](tasks.md#long-work-and-the-desktop).

## Harnesses

Each Agent is pinned to one harness by its model:

| Models | Harness | Session store |
| --- | --- | --- |
| Every Claude model | Claude Agent SDK | `CLAUDE_CONFIG_DIR=/data/agents/<agent-id>/claude/` |
| Every other model, including GPT, Grok, and Gemini | Pi Durable | Pi's file backend under `/data/agents/<agent-id>/pi/` |

`/data/agents/<agent-id>/session.json` records `{ generation, harness, nativeSessionId }`. The
session never leaves the volume. Changing the Agent's machine changes where tools run and nothing
about the session.

### Claude Agent SDK

- Pinned in `apps/runner/package.json` with an exact version. A bump is its own PR and
  re-records the fixtures.
- Native tools off except `WebSearch` and `WebFetch`, which run in the runner and reach the
  internet, never the machine. `Task`/`Agent`, `Bash`, `Read`, `Edit`, `Write`, `Glob`, `Grep`,
  `NotebookEdit`, `TodoWrite`, `Skill`, `Monitor`, and the cron tools are off.
- Haus tools are one in-process SDK MCP server named `haus`, the only MCP server
  (`strictMcpConfig`). The model sees them as `mcp__haus__<name>`.
- The system prompt is the Haus composed prompt alone, not the `claude_code` preset, because the
  preset teaches tools that are off. R3 measures that change through the prompt contract.
- No setting sources: no user, project, or local settings, `CLAUDE.md`, plugins, or hooks from
  disk.
- Effort, adaptive thinking, and Haiku 4.5's extended thinking carry over from the Claude Code
  driver unchanged.
- Streaming input mode. Busy delivery writes a user message into the live query, which Claude
  queues to its next safe boundary, as the stream-json driver did.
- Plan usage (`turn-finish.claudePlanUsage`) is read after a turn when
  `HAUS_CLAUDE_USAGE_REFRESH=1`, as before.

### Pi Durable

- `@earendil-works/pi-durable` 1.5.2, with its lockstep siblings `pi-ai`, `chord` and `pi-schema`
  at 1.5.2, pinned exactly in `apps/runner/package.json`. 1.5.1 fixed a task that stuck when
  parallel tool calls ended during a scheduler pass, and 1.5.2 carries the same durable code. Pi's
  next minor changes its storage format, so a bump checks that existing stores still open. All Pi
  code sits in `apps/runner/src/pi/`.
- Sessions use Pi's SQLite file backend, one file per session at
  `/data/agents/<agent-id>/pi/<nativeSessionId>/session.sqlite`. Pi's JSONL backend keeps the whole
  history in memory, which an endless session cannot afford. `nativeSessionId` is a runner UUID,
  because a Pi store has no session id of its own, so a rotated generation is a new file. One
  process writes a store at a time, and the per-Agent turn lock guarantees it.
- Pi's own tools are never installed. Haus registers its tools as Pi custom tools.
- The system prompt is the Haus composed prompt alone, rendered as one untagged extension section.
  Pi's conversation `instructions` stay unset, because Pi wraps them in `<instructions>` tags. Pi
  has no default prompt or context-file discovery to turn off.
- Pi has no event stream. The harness builds `TurnEvent`s by observing each commit to the
  conversation (`pi.live` partials, tool slots and run failures) and its committed entries, with
  partials committed every 50 ms. Usage comes from each committed assistant entry.
- Busy delivery uses Pi's steering queue, which places a steer at the next tool boundary. A steer
  counts as delivered only once Pi has placed it in conversation history, not when Pi queues it.
  Pi starts a successor run for any steer still queued when a run answers, so a Pi turn lasts until
  the conversation is idle. On abort, the harness withdraws every steer Pi has not placed and
  returns it through `unconsumedSteers()`, so the executor redelivers it as it does for Claude.
- Pi compacts at a token threshold: the window less a reserve. The harness reserves 15 percent of
  the model's window, held between Pi's default of 16,384 and 40,960 tokens, on every session it
  opens. A summary Pi cannot finish fails the turn. Pi Durable is patched so the summary of an
  endless session stays bounded: each one merges the last instead of preserving it, aims for about
  6,000 words, uses the model's own output limit, and thinks at medium or below. See
  [Dependency Patches](../docs/operations/dependency-patches.md) for when the patch goes.
- A Pi compaction the answer waits on opens the `compaction` tool pair when it starts and settles
  it on the summary or the failure. One that runs in the background journals only its summary.
- A turn left running by a crash is aborted when its store reopens, not resumed into a turn no one
  observes. The interrupted-turn input reports it, as for Claude.
- Providers come from Pi: `openai-codex` (ChatGPT plans), `xai`, `google` and `openrouter`. The
  run's model connection names the provider, and its credential comes from the Server, never from
  ambient environment or files.

### Pinning and reset

A model change resets the session, as ADR 0011 already says. A change that crosses harnesses is
the same reset and nothing more: the native stores are incompatible, so nothing carries over.

Reset rebuilds from Drive. The next turn starts a fresh session with the composed prompt, which
carries the current rules and `MEMORY.md`, and the pending inbox. There is no constructed
briefing ([ADR 0011](../docs/adr/0011-agents-own-one-global-session.md#considered-recycle-on-cold-wake)).
The Agent reads recent history itself with `haus message read`.

Resume recovery stands as [Sessions](sessions.md) defines it. A native session the harness proves
unusable throws `RuntimeResumeRejectedError`, the runner rotates the generation, and the Agent
cold-starts once.

### Cutover

R3 left these Computer turn features unported, and R4 ports each before it moves an Agent:
execution journal upload (including journaling dispatches the ledger recovers as `unknown`;
ported, see [Execution journal](#execution-journal)),
thoughts, rich-reference projection of message content, and Claude plan usage after a turn.

R4c moved idle compaction ([Idle compaction](#idle-compaction)).

R4b already moved these: `drive-pull` when a runner run starts and `drive-push` when it settles
(Drive folder below); voice calls that no longer need a healthy Computer; and restart, session
reset, and full reset on the runner. `agent-restart`, `agent-reset`, and `agent-retire` ride the
runner socket. Restart and a session reset close the Agent's warm harness process, so the next
turn resumes cold or, after a generation change, starts fresh. A full reset and retire also
delete `/data/agents/<agent-id>/`. The runner records the session generation it last applied in
`/data/agent-sessions/<agent-id>.json`, outside the Agent's directory. A reset applies only when
its generation is newer, aborts a turn from an older generation, and refuses queued runs that a
reset replaced. A restart also refuses the runs queued before it, since the Server interrupts
the Agent's active run before it restarts. `runner-start` carries `sessionResetKind`, so the first run of a newer generation
applies a reset the runner missed while it was offline. Restart and retire abort the turn in progress; resets abort a turn from an older generation. The Server sends
`agent-retire` to the runner from R4d, when the Computer path that sends it today is deleted.

Managed skills are ported. The Server seeds the factory-managed skills into each Agent's Drive
area as Haus-authored revisions at creation, after a full reset, and at Server start
([Skills](skills.md#managed-skills)), so no launch has to. The runner delivers the skill update
notice (Instructions below). R4d deleted the Computer's own launch seeding with the rest of its
Agent paths.

R5 lands Pi Durable before R4, so the cutover has both harnesses and every Agent has one for
its model. R4 moves every Agent at once and resets every session. No native session is copied from a
Computer. Codex and Grok Build stores cannot load in Pi, and a Claude Code session would resume
with a recorded system prompt and tool set that no longer exist. Each Agent's first runner turn
is a reset turn as above, with its generation rotated and its pending inbox offered again. R4
rehearses this on the dev Server with every seeded Agent first.

## Turns

The turn executor moves from `apps/computer/src/harness/` to the runner unchanged in contract.
The `TurnEvent` vocabulary, steering, unconsumed steers, compaction reporting, activity projection, the execution journal, and thoughts keep their current
shapes and consumers. Below is what each now means on the runner.

### Driver contract

A `RuntimeDriverFactory` binds a harness to one turn's launch facts: harness, model, reasoning
effort, composed instructions, the Agent's session directory, the tool set, and the run's
credential.

| Member | Contract |
| --- | --- |
| `bootstrapFingerprint(signal)` | Hash of the harness version and its launch options. Drift parks and restarts a resumed session. |
| `openSession({ sessionId, resumeFrom, signal })` | Fresh session, or a native resume of `resumeFrom`. A resume the harness proves unusable throws `RuntimeResumeRejectedError`, and nothing else does. |

A `RuntimeSession` keeps `isResume`, `sessionId`, `startTurn({ prompt, signal })`, `steer(text)`,
`detach()`, `stop()`, and `destroy()` with their current meanings. `startTurn` loses `wake`,
because nothing starts a turn on its own (Removed below). `RuntimeTurn.unconsumedSteers()` and
`settle()` keep their contracts and the 20-second settle bound.

### TurnEvent

```ts
type TurnEvent =
  | { type: 'progress'; nativeType: string }
  | { type: 'reasoning-start' | 'reasoning-end'; id: string }
  | { type: 'reasoning-delta'; id: string; text: string }
  | { type: 'text-delta'; id: string; text: string }
  | { type: 'tool-call'; toolCallId; toolName; input; nativeName?; providerExecuted?; invalid? }
  | { type: 'tool-result'; toolCallId; toolName; output; isError?; nativeName?;
      providerExecuted?; invocation?: InvocationOutcome }
  | { type: 'tool-error'; toolCallId; toolName; error; nativeName?; providerExecuted? }
  | { type: 'session-failure'; category; severity: 'error' | 'warning'; title }
  | { type: 'step-finish'; usage: RuntimeTokenUsage | null; contextTokens: number | null }
  | { type: 'turn-finish'; usage: RuntimeTokenUsage | null; claudePlanUsage }
  | { type: 'error'; error: unknown }
  | { type: 'abort' };
```

- `providerExecuted` marks `WebSearch`, `WebFetch`, and a Pi provider's hosted web search. Every
  other tool is a Haus tool.
- A `tool-result` for a machine tool carries its invocation outcome, so activity and the journal
  show `offline` and `unknown` as themselves, not as generic errors.
- The `subagent-*` events, `tool-read-location`, and `sourceToolCallId` are deleted with the
  native tools that produced them.
- Usage, `contextTokens`, fatal `session-failure`, `error`, and `abort` keep their current
  semantics.

### Instructions

The runner composes every turn's instructions from the Server's current Drive revisions
([ADR 0054](../docs/adr/0054-drive-holds-what-agents-know-and-follow.md) decision 7), read with
the run credential, never from a machine. The guarded prompt text, the inbox formatters, and the
memory block live in `packages/agent-prompt` (`@haus/agent-prompt`), so the Computer and the
runner render the same text from one source until R4 deletes the Computer's composition. The
prompt contract (the size cap, `test:prompt-contract`, and
`managed-instructions.test.ts`) moved there in R3.

The instructions are launch state, sent as each request's one system prompt, so a change replaces
the old prompt on the session's next turn with the conversation kept (specs/sessions.md
"Instruction updates"). A Claude session relaunches on the new prompt with Claude Code's prompt
record off; a Pi session re-renders the Haus section and folds it into one leading prompt.

Rules and memory ride the turn input, ahead of the turn content, as ADR 0052 delivers
`MEMORY.md`. The runner reads the rule layers broadest first, `haus/AGENTS.md`, then its home
Project's `projects/<key>/AGENTS.md`, then `agents/<handle>/AGENTS.md`, by path with the run
credential. The key is `projectKey` on the Agent's own profile (`GET /api/agent/profile`). An absent file
is no layer. A fresh
session receives every present layer. A resumed session receives a layer only when its digest
differs from the session's rule receipt, and a layer the session saw that is now gone is announced
once as deleted. The receipts sit in `session.json` beside the memory receipt and move the same
way: they advance after a completed turn, hold after an interrupted one, and reset after a
compacted one. A layer the runner could not read keeps its receipt. An Agent moved to another
Project receives the new Project's file as a new layer; the old Project's receipt stays unread and
is not announced. Every Agent works in its one Project (generalists retired 2026-11-20,
[projects.md](projects.md#generalists)), so no other Project's file joins the turn. The block text
is `formatRulesBlock` in `@haus/agent-prompt`.

Skills load from Drive. The runner lists the Agent's skills in its instructions by name and
description, from `agents/<handle>/skills/*/SKILL.md`, and the Agent opens one with
`haus skill view`. The listing text goes through the prompt contract in R3.

When the Server's seeding updated a managed skill the Agent had not edited, the next turn carries
the skill update notice, `managedSkillChangeText` in `@haus/agent-prompt`, after the turn content,
where the Computer puts it too. The pending updates are Server state, not session state, because a
session reset must not drop them. The runner reads them with
`GET /api/agent/managed-skills/notice` beside the rule and memory reads. After a completed turn it
sends `POST /api/agent/managed-skills/notice/ack` naming the releases it announced, so an update
that landed during the turn stays pending. An interrupted or failed turn sends no receipt, and the
next turn carries the notice again. A notice the runner could not read is left for the next turn.

### Execution journal

Each runner run writes the execution journal a Computer turn writes
([ADR 0048](../docs/adr/0048-execution-journals-sync-to-the-server.md)), with the Computer's
journal store, presenter, redaction, and uploader (`apps/runner/src/journal/`). The run's log and
snapshot sit in `/data/agents/<agent-id>/runtime/execution-journal/`. Its tool calls, tool
results and errors, and reasoning come from the run's `TurnEvent` stream, and a machine tool
result whose invocation did not complete journals as `{ invocation, output }`. The runner uploads
`agent-execution-journal-records` over its socket while the run runs, the Server answers each
frame with `agent-execution-journal-ack`, and a `<runId>.uploaded` marker records a settled run
the Server stored. On every connect the runner resends each unmarked run younger than 30 days
whole from disk, so a run a restart cut off reaches the Server. A run's journal files and marker are
deleted once the run is uploaded and older than those 30 days.

The Server stores a runner frame only for a run it minted the runner a run credential for, with
the same storage, retention, and reads as a Computer's; any other frame is refused. The runner's
known secrets are its runner token and its secret-named environment values, and run credentials
redact by shape.

Recovery journals what the ledger recovers. For each run holding a dispatch the runner marks
`unknown` at start, it reopens that run's journal, records each such tool call as failed with
`{ outcome: 'unknown', dispatches, message }`, and settles the journal: `failed` with
`RunnerCrashedError` when the run was still running, or its earlier status when it had settled.
A crashed run with no such dispatch settles its journal `failed` when the Server resends its
start. A reopened journal marks a tool still running as interrupted with the journal's one
restart reason, `computer_restart`.

### Idle compaction

Idle compaction moves to the runner's Claude Agent SDK harness with every rule unchanged: the
gate, arming at 90 percent of the one-hour cache, the skips, `/compact` on the parked session,
the races, the spend reading, and the `agent-idle-compaction` record. The Server sends
`runner-runtime-settings` to the runner instead of `server-runtime-settings` to Computers. Pi Durable has no idle
compaction, and the setting has no effect on its Agents.

What the runner does:

- **Gate.** One runner serves every Server of a deployment, so the setting is per Server. The
  `runner-runtime-settings` frame lists the live Servers with idle compaction on, and every
  `runner-start` names its Agent's Server. An Agent compacts only while its own Server is in the
  list; nothing compacts until the first frame. The Server sends the list on every runner attach
  and on every change, in order, so an attach read that began before a change can never land
  after it. A change arms the parked sessions of Agents whose Server turned it on and cancels the
  timers of Agents whose Server turned it off.
- **Arming.** When a Claude session parks after a turn, the warm pool arms one timer per Agent at
  90 percent of the way from the last main request to the end of the one-hour prompt cache, 54
  minutes. Nothing is armed when the setting is off, before the session's first request, when its
  last request did not write the one-hour cache, or when the pool would close the session first.
  The last request, its prompt size, the cache lifetime it wrote, and the plan's rate-limit
  status are read off the SDK stream. The minimum prompt is
  `max(100000, CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS ?? 200000)`.
- **Skips.** At fire time the compaction is skipped, and logged, when the timer is more than a
  minute late (a sleeping machine), a newer request moved the session, the prompt is under the
  minimum, the plan is near its usage limit, the session holds background work (`background_tasks_changed`
  lists a live task or sub-agent), or the Agent is busy: a run is queued, running, or waiting
  behind a reset or retire. Pi Durable sessions never arm.
- **Run.** The runner sends `/compact` as a user message on the parked session and waits for the
  compact boundary, the summary, and a result naming that message. A session that ends, refuses,
  or reports no boundary rejects it, and a compaction that outlasts 10 minutes ends its session so
  the next turn resumes cold.
- **Races.** One compaction runs per Agent at a time. A turn that needs the session waits for a
  running compaction and for the reset of its delivery receipts, and never interleaves with it. The
  turn shows `compacting` while it waits. The wait honors the run's stop: a stopped run leaves the session parked and does not wait behind a
  hung `/compact`.
  The idle close skips a session that is compacting and takes it on the next expiry sweep. A reset,
  restart, retire, eviction, or shutdown closes the session and cancels its timer. A claimed
  session disarms.
- **Receipts.** The compaction may have summarized the memory and rules away, so it resets the
  memory digest and the rule digests in `session.json`, as a compacted turn does. A turn reads
  `session.json` after it opens its session, so it sees the reset.
- **Spend and record.** The compaction's cost and token usage are the difference of the
  process's cumulative cost and model usage before and after, because its own result reports
  zero. The runner journals the compaction under its `compaction-` id as the `compaction` tool
  pair (trigger `idle`, tokens, summary), as a turn's compaction is journaled, then sends an
  `agent-idle-compaction` frame up the runner socket, and the Server records it as the Agent's completed turn so Usage counts it. A
  resend changes nothing.

## The Agent's tools

| Model family | Machine tools | Runner tools |
| --- | --- | --- |
| Claude | `bash`, `str_replace_based_edit_tool`, `process_read`, `process_kill` | `execute`, `WebSearch`, `WebFetch` |
| GPT | `shell`, `apply_patch`, `view_image`, `process_read`, `process_kill` | `execute`, `web_fetch`, web search |
| Every other Pi model | `bash`, `str_replace_based_edit_tool`, `process_read`, `process_kill` | `execute`, `web_fetch`, web search |

Web search on Pi is the provider's own search, hosted in the request or behind a `web_search`
tool ([Web reach](#web-reach)).

Each machine tool keeps the input shape its models are trained on:

| Tool | Input |
| --- | --- |
| `bash` | `{ command: string, timeout?: number, description?: string, background?: boolean }`, Claude Code's Bash shape with `background` in place of `run_in_background` |
| `str_replace_based_edit_tool` | `{ command: 'view' \| 'create' \| 'str_replace' \| 'insert', path, file_text?, old_str?, new_str?, insert_line?, view_range? }`, Anthropic's text editor shape |
| `shell` | `{ command: string[], workdir?: string, timeout_ms?: number, background?: boolean }`, Codex's shape |
| `apply_patch` | `{ input: string }`, Codex's patch grammar |
| `view_image` | `{ path: string }` |
| `process_read` | `{ processId: string, afterSeq: number }`, a background process's output after a byte cursor ([tasks.md](tasks.md#long-work-and-the-desktop)) |
| `process_kill` | `{ processId: string }` |

Every machine tool also takes an optional `computer`, a Computer id or name
([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md)
decision 4). Without it the call runs on the Agent's home; nothing stays switched between calls.
`execute`'s `browser` and `desktop` built-ins take `{ args, computer }` the same way. Only the
Server resolves it ([Lifecycle](#lifecycle)).

The implementations come from Pi's MIT tool code where Pi has the operation (bash spawning,
process-tree kill, truncation, file reads, exact-match replacement) and from OpenAI Codex's
Apache-2.0 `apply_patch` parser for the patch grammar. Ported code lives in its own folder
(`apps/computer/src/invocations/pi/` for Pi) with the upstream license and a `PROVENANCE.md` that
maps each file to its upstream path and commit. The no-comments lint rule forbids a provenance
header in the file itself.

R2 built the Claude tools, `bash` and `str_replace_based_edit_tool`, plus `view-image`. R5 built
the GPT tools with Pi Durable, the first harness that serves GPT models. `apply_patch` is the
`edit` operation's `{ command: 'apply_patch', input, cwd? }` variant, applied by the Codex parser
ported to `apps/computer/src/invocations/codex/` (Computer protocol 40). Every hunk is checked in
memory before any write, so a refused patch changes nothing, and Add File over an existing file
or Move to onto one is refused where Codex would overwrite. Every destination write commits
before any source is removed, so a failed write never loses a moved or deleted file. `shell` quotes its argv into one
`bash` command. When the argv is a `bash`, `sh` or `zsh` `-c`/`-lc` wrapper, the lone-`haus` check
reads the inner script, because GPT models wrap nearly every command that way.

Every call starts in the Agent's working directory on the machine, `<agent-root>/workspace`, with
no cwd or environment carried from the call before. A command runs under `/bin/bash -c` in its own
process group, with the environment reminder scripts get: the Agent's `HOME`, a `PATH` of the
secrets wrapper and the runtime search path, and `LANG`, `LC_ALL` and `TMPDIR` when set. `view`
returns an image file as an image. The Computer sends images as they are, up to 5 MiB, and the
runner resizes them for the model it serves, because the runner knows that model's limits and the
Computer carries no image library. `view` of a PDF, recognized by its `%PDF-` magic bytes rather
than its extension, returns the file's bytes as `application/pdf`, up to 25 MiB, and the runner
turns them into text and page images for every model. The Computer carries no PDF library
either. `create` overwrites an existing file.

**PDFs reach the model as text and page images**, as Claude Code's native Read showed Claude the
pages themselves. The runner extracts each page's text with `unpdf` (2.1.0, pinned exactly; a
maintained wrapper over Mozilla's PDF.js that runs in Bun) and puts `[Page <n> of <total>]`
before each page. A page with no text reads `(No text on this page.)`. On a PDF, `view_range`
selects pages, not lines: `[start, end]` counts pages from 1, and an end of `-1` runs to the last
page. A view shows whole pages until the next would pass 2,000 lines or 50 KiB, then names the
`view_range` that continues, in pages. A first page over that cap shows its first 50 KiB and says
it was cut. The text carries no line numbers, because no PDF line is a `view_range` target.

A view reads only the pages it shows: text is extracted page by page from the selection's first
page until the cap stops it, never the whole document first, and each page's parsed content is
released after use. The runner decodes the payload once and hands those bytes to PDF.js without
copying them. Three limits bound the work, in `pdfLimits` and `maxImagePixels` under
`apps/runner/src/tools/`:

- **2,000 pages.** A longer PDF is refused before any page is read, with "PDF has <n> pages; the
  limit is 2000."
- **16,777,216 pixels per embedded image** (PDF.js `maxImageSize`, 2^24, a 4,096 px square).
  PDF.js skips a larger image instead of decoding it, so a scan at 300 dpi on Letter or A4 still
  renders and one hostile image cannot claim gigabytes.
- **60 seconds.** Reading, extracting, and rendering run under the invocation's stop signal and
  this timeout. A stop rejects at once, as other tools do. The timeout destroys the document and
  answers "Reading this PDF took longer than 60 seconds, so view stopped."

The Computer opens the file once without blocking, refuses anything but a regular file (a FIFO or
a device says it is not a regular file before any read), and reads at most 25 MiB plus one byte
from that handle, so a file that grows past the limit after its size check is still refused.

The runner renders a page as an image when:

- **It has no text layer.** Its extracted text is empty, as a scanned page's is.
- **It carries figures.** Its pdf.js operator list paints images (image XObjects, inline images,
  and image masks) whose transformed areas add up to at least 3% of the page, or paints at least
  16 paths (`constructPath` with a fill or stroke). The 3% floor drops a header logo or an icon
  and keeps a two-inch figure on a Letter page. The 16-path floor drops underlines and table
  rules and keeps a chart's bars, ticks and gridlines. Only pages with text need the operator
  list, and only pages whose text the view shows are inspected.
- **The Agent asked for it.** Every page a `view_range` selects returns its text and its image.

A view without `view_range` renders at most 5 pages, and one with `view_range` at most 10. A
view whose figure or scanned pages pass the bound names them in a line and gives the
`view_range` that shows one, and a range wider than 10 pages names the pages it showed without
images and the `view_range` that shows them. Each image fits its longer side to 1,568 px, the
size above which Claude downscales an image and within what GPT and Gemini models take. A page
encodes as PNG, or as JPEG at quality 0.8 when it has no text or its images cover at least half
of it, because a scan rendered as PNG runs to several MB. A page that fails to render keeps its
text and a line naming the failure. The tool result holds the parts in page order, each rendered
page's image after its text. Claude models get them as MCP `image` blocks, and Pi models get the
same image parts `view_image` returns; pi-ai replaces an image with a placeholder for a model
without image input.

Rendering runs on the runner with `unpdf`'s `renderPageAsImage` over `@napi-rs/canvas` (1.1.0,
pinned exactly): Skia compiled to a Node-API addon, with no browser and no system libraries. It
ships prebuilt per platform as optional dependencies, and `bun.lock` records
`@napi-rs/canvas-linux-x64-gnu` and `@napi-rs/canvas-linux-arm64-gnu`, so the Dockerfile's
`bun install --frozen-lockfile --filter @haus/runner --production` on `oven/bun:*-debian` picks
the binary for the image's architecture with no build step and no install script.

A PDF may name one of the 14 standard fonts, such as Helvetica, without embedding it. The runner
draws such text from the standard font data of `pdfjs-dist` (6.4.299, pinned exactly to the
PDF.js version `unpdf` bundles), passed to PDF.js as `standardFontDataUrl` with system fonts off,
so a page image looks the same on any host and the runner image needs no installed fonts. The
same production install puts `pdfjs-dist`'s `standard_fonts` directory in the image.

A live probe on 2026-11-19 (Claude Agent SDK 0.3.326, Haiku 4.5, `claude-pdf-live.test.ts`)
returned an SDK MCP tool result holding an MCP `resource` block with an `application/pdf` blob.
The SDK saved the blob to disk and sent the model only the text "Binary content
(application/pdf, 895 bytes) saved to …", so the model could not read it. A document block
through a tool result waits on the SDK carrying one, so Claude models get page images instead.

### `haus` runs on the runner

The `haus` CLI is the Agent's way to act in Haus, and it never needs the machine. When a `bash`
or `shell` command is exactly one `haus` invocation, the runner runs it itself against the Server
with the run credential, and nothing reaches the machine. That covers every message send, so an
Agent talks while its machine is offline. The prompt's commands stay as they are.

The runner parses each command with a POSIX shell parser. It is a lone invocation when it is one
simple command whose program is `haus` and whose words are literal after quote removal. Its
stdin may be a quoted heredoc, an unquoted heredoc with no `$` or backquote, or a literal
here-string. Otherwise:

- A command with `haus` anywhere else (a pipeline, a list, a substitution, a variable or glob in
  its words, a redirection) is refused before dispatch with `Code: HAUS_NOT_ALONE` and the next
  action "run `haus` as its own command". This is the existing one-command-per-shell-call rule
  ([haus-cli.md](haus-cli.md#1-shape)) made exact.
- Every command without `haus` goes to the machine as an invocation.

A `haus` flag that names a machine path reads or writes it through a `file-read` or `file-write`
invocation on the Computer the enclosing `bash` or `shell` call targets with its `computer` field,
or on the home when it names none
([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md)
decision 5): `attachment upload --path`, `attachment view --output`, `drive view --output`,
`image generate --reference <path>`, `image wait --out`, `trigger preview --payload-file`, and
`trigger create|rotate --output`. Only those commands need the machine. A write works at any
size up to the 50 MiB attachment limit: bytes over 700 KiB go up first and the `file-write`
carries a reference ([Large payloads](#large-payloads)). A webhook secret written by `--output`
crosses the Server once, inside the invocation, and is never stored in an invocation record or
the journal.

A `haus` argument never resolves against the runner's disk, which holds every Agent's sessions.
The runner's command table (`apps/runner/src/haus/command-access.ts`) classifies every Agent CLI
command as Server-only, routed through the flags above, or refused. `drive view` reads through
the Server: it prints a text file, or writes `--output` to the machine, which is how a Task, with
no `drive/` folder, reads Drive. A command the table
does not know is refused with `Code: UNKNOWN_HAUS_COMMAND`, so a new CLI command cannot touch a
local path until it is classified. The CLI child runs in a fresh per-call directory with an
empty `HOME`.

The machine has no `haus` wrapper, proxy, or runner token for Agents. The Computer's loopback
proxy, its local inbox answers, its visibility receipts, and its send-outcome tracking move into
the runner's `haus` handler.

The Agent CLI lives in `packages/agent-cli` (`@haus/agent-cli`). The runner runs its `bin`
entry (`@haus/agent-cli/bin`) as a child process against a runner-local loopback proxy. The proxy
holds the run credential and adds `Haus-Dispatch-Id`, so the CLI never sees a Server-valid
credential. The CLI needs no host interface: it reads `HAUS_AGENT_ID`, `HAUS_SERVER_URL`, and
`HAUS_AGENT_TOKEN_FILE`, talks HTTP to whichever loopback proxy `HAUS_SERVER_URL` names, and
touches only the paths its flags name. The Computer embeds the same package behind `__agent`
until R4 deletes the Computer's Agent paths.

### `execute`

`execute` moves from the Computer to the runner unchanged in contract ([MCP](mcp.md#agent-execution)):
Headless Executor in a disposable QuickJS child, `tools.search`, `tools.describe`, and
`tools.call`, with today's limits. Its catalog holds the Agent's granted Server MCP tools and one
built-in, `browser`, which relays agent-browser on the machine as a `browser` invocation, and
`desktop`, which relays agent-desktop as a `desktop` invocation ([Computer use](computer-use.md)).

### Web reach

Claude Agents keep the SDK's native `WebSearch` and `WebFetch`. Pi has no web tools of its own,
so the runner gives every Pi Agent `web_fetch` and web search. Both run on the runner and reach
the internet, never the machine. The tool descriptions and the not-configured answer are
`runnerToolDescriptions` and `webSearchNotConfigured` in `@haus/agent-prompt`.

| Tool | Input |
| --- | --- |
| `web_fetch` | `{ url: string }` |
| `web_search` | `{ query: string, count?: number }`, 1 to 20 results, 10 by default |

`web_fetch` takes no `prompt`, unlike Claude's `WebFetch`: the runner has no small model to
answer one, so it returns the page itself. It fetches one `http` or `https` URL:

- It follows at most 5 redirects. Before each hop the runner resolves the host once and refuses
  the hop when any address is not public: private (RFC 1918, IPv6 unique local), loopback,
  link-local, IPv6 site-local (`fec0::/10`), CGNAT (`100.64.0.0/10`), NAT64 (`64:ff9b::/96`,
  `64:ff9b:1::/48`), IPv4-translated (`::ffff:0:0:0/96`), unspecified, multicast, benchmarking, or
  reserved, with IPv4-mapped IPv6 checked as IPv4. The hop then connects to the first vetted
  address through a `node:http` request whose `lookup` returns only that address, so DNS is never
  asked again and a host that rebinds after the check cannot redirect the connection. The URL
  keeps the hostname, so the Host header and TLS SNI name the original host. The container's
  network deny stays the primary guard. This check is defense in depth, and it protects
  development, where the runner is a local process.
- It reads at most 5 MiB of body, and a fetch ends after 30 seconds, redirects included.
- HTML becomes Markdown through `turndown` 7.2.4, with scripts, styles, `noscript`, `template`,
  and SVG removed and links made absolute. Text, Markdown, JSON, and XML pass through as text.
  Any other type is described by its type and size, with none of its bytes.
- The model sees the first 2,000 lines or 50 KiB, whichever is smaller, with a line naming what
  was cut.

Web search always goes through the model's own connection. Haus holds no search key of its own.
A provider either hosts the search inside the model's request, or Haus calls it from a
`web_search` tool:

| Provider | Shape | Login | Cost |
| --- | --- | --- | --- |
| ChatGPT plan (`openai-codex`) | Hosted: OpenAI's `web_search` tool on every generation request, as Codex's `web_search = "live"` sends it | The ChatGPT connection's sign-in | Draws on the plan's Codex usage; no per-call API charge |
| xAI | Hosted: xAI's `web_search` server-side tool on the Responses request | The xAI connection's key | Each search call is billed to the key, $5 per 1,000 in xAI's pricing at 2026-11 |
| Google | `web_search` tool: one `generateContent` request to the Agent's own model with only `googleSearch`, answered with the grounded text and its sources | The Gemini connection's key | Gemini 3 bills each search query after 5,000 free a month, then $14 per 1,000 |
| OpenRouter | Hosted: OpenRouter's `openrouter:web_search` server tool on every Chat Completions or Messages request, with its default `auto` engine | The OpenRouter connection's key | Billed to the key. Anthropic, Google, OpenAI, Perplexity and xAI models search natively at their provider's price; every other model searches through Exa at $0.007 a request, at 2026-11 |

Haus sends OpenRouter's server tool, not its older `web` plugin: with the server tool the model
decides when and how often to search, and OpenRouter runs every search inside the request.

Google takes the tool shape because Gemini combines `googleSearch` with function declarations
only under `toolConfig.includeServerSideToolInvocations`, and then needs every `toolCall` and
`toolResponse` part sent back with its thought signature. Pi 1.5.2's Gemini adapter drops those
parts, so a hosted search would break the next request. A separate grounded request leaves the
Agent's own transcript as ordinary function calls. Gemini names each grounded source by a
`vertexaisearch.cloud.google.com/grounding-api-redirect/` link. The runner asks each one, with a
`HEAD` request that does not follow the redirect, where it leads, and lists the page it names. A
link that does not answer with a redirect within 5 seconds stays as Gemini sent it, since it still
works. A grounding chunk whose link is not a URL is skipped, and the search keeps its other
sources.

pi-ai 1.5.2 has no option for hosted tools, so each Pi session gets a thin shim over its model
collection. On `streamSimple`, which carries generation requests, the shim appends the hosted
tool for the request's provider to the request body after Pi Durable's own hooks, and reads the
provider's stream events. Compaction's `completeSimple` request is left alone. Pi keeps no
search item in the stored transcript, and with `store: false` the model is not sent its old
searches. Its answer text carries what it learned. Each search reaches the turn's events as a
`providerExecuted` `webSearch` tool call and result, like Claude's, with its query and its
sources. The shim reads a search from each wire API:

- Responses (ChatGPT plan, xAI): each `web_search_call` item, with its query, the sources it
  lists, and the page an `open_page` or `find_in_page` action names. The response's
  `url_citation` annotations join the last search's sources.
- Chat Completions (OpenRouter): no search item reaches the client, so one search stands for the
  response, with no query. It appears when a chunk carries `url_citation` annotations or its usage
  counts `server_tool_use_details.web_search_requests`, and the annotations are its sources.
- Messages (OpenRouter's Anthropic models): each `server_tool_use` block named `web_search`, with
  the query its input streams, the results of its `web_search_tool_result` block, and the
  `web_search_result_location` citations of the answer text.

Every source URL drops its fragment and its `utm_*`, `ref`, and similar tracking parameters, so
one page cited twice is one source. An Agent with a hosted search has no `web_search` tool.

These sources reach the turn's events, never the message: an Agent posts through
`haus message send`, so it cites a page as a Markdown link in the body, and the Server strips
ChatGPT's private-use reference markers at send ([ADR 0061](../docs/adr/0061-citations-are-markdown-links.md)).

Each search belongs to the request that ran it. A request that ends in an error or a stop drops
its searches, and every turn starts and ends with an empty search log, so a retried attempt or a
stopped turn never reports a search in a later answer or turn on the same warm session.

The response parsing that came from [pi-web-search](https://github.com/ttttmr/pi-web-search)
1.7.0 (MIT) is vendored, adapted to Haus types, in `apps/runner/src/pi/vendor/pi-web-search/`
with its license and a `PROVENANCE.md` that maps each file to its upstream path and commit:
the URL cleanup, Gemini's redirect resolution, the two `url_citation` shapes, and the Messages
search blocks. Haus does not run pi-web-search as a Pi extension; its request side calls each
provider from a tool of its own, where Haus hosts the search in the Agent's request.

Search is a per-connection setting in Settings → Models, on by default: each ChatGPT, xAI,
Gemini, and OpenRouter connection carries `webSearch` ([Model connections](model-connections.md)).
`webSearchOn` in `apps/runner/src/pi/pi-web-search.ts` answers from the run's connection whether
it searches. The setting's effect on the Agent's tools and requests is part of the Pi launch
fingerprint, so turning it off or on restarts warm sessions. A Pi Agent without search keeps a
`web_search` tool that answers that web search is not configured and points at `web_fetch`.

### Removed

These end at R4 and are named here as intentional capability removals:

- **Sub-agents.** `Task`/`Agent` is off. Parallel work goes to
  [Tasks](tasks.md).
- **Background shells.** A command runs within its invocation's timeout. Work longer than ten
  minutes runs as a background process (Computer protocol 51).
- **Everything that served them:** the sub-agent wake, `agent-background-work`, the background
  work reporter, the warm-pool exemption, the `subagent` inbox kind, and `agent-stop-background`.
- **Codex native image generation.** Agents generate images with `haus image`
  ([Image Generation](image-generation.md)).
- **Grok Build as an Agent runtime.** Grok models run on Pi Durable through xAI.

### Deferred

- **Images to the model from an attachment reference.** `view_image` and `view` on a large image
  return a reference the runner cannot read until R3b adds the runner read path. Resizing an image
  for its model comes with that read.
- **PDFs for GPT models.** GPT Agents have `view_image`, not the editor's `view`, so a PDF reaches
  them only through shell tools on the machine.
- **Pi compaction between turns.** A Pi compaction that lands outside a Haus turn has no observer,
  so the memory and rules receipts do not reset for it.

## Dispatches

A dispatch is one action a tool call takes outside the model: a machine invocation, an Agent API
request from a `haus` command, or a Server MCP call from `execute`. Every dispatch keeps one
contract wherever it runs. It has an id, it is recorded as accepted before it runs, and it never
runs twice.

A dispatch's id is `(runId, toolCallId, seq)`. `toolCallId` is the harness's id for the tool
call, and `seq` counts that call's dispatches from 0 in the order the runner makes them. A
`bash` call with no `haus` makes one dispatch. A `haus` command with a machine path makes one
`file-read` or `file-write` dispatch per path, then its Agent API requests. An `execute` program
makes one per `tools.call`, `browser` included. The Server mints a stored id for each dispatch it
records, keyed by `(runId, toolCallId, seq)`, so a resend of the same key returns the same
record.

### Runner ledger

The runner keeps a ledger per Agent at `/data/agents/<agent-id>/runtime/dispatches/`, one
`<runId>.<toolCallId>.<seq>.json` per dispatch with `{ kind, state, acceptedAt, finishedAt?,
outcome? }`, written by atomic replace. The runner writes `accepted` and syncs it to disk before it
sends the request, then writes the outcome when the answer arrives. A finished record is pruned 24
hours after its run settles. The runner stores a run's turn summary, then writes its settle time
once to `/data/agents/<agent-id>/runtime/settled-runs/<runId>.json`, then reports the run. A run
with no settle time keeps every record however long the runner was down, and a settle time goes
with its run's last record.

A runner that starts with records still `accepted` marks each `unknown`, writes it to the Agent's
execution journal for that run, and never sends it again. A run the runner finds still `accepted`
is never relaunched: when the Server resends its start, the runner settles it failed with
`runner-crashed`, and the Server [continues it](#continuing-a-cut-turn) in a new run. Every settled
run, crashed or not, reports `outputProduced` when it sent a message or the ledger holds any
dispatch for it, so the Server does not requeue work whose effects may already exist; a failed run
with neither reports none, and its inbox requeues. The Agent's next turn opens by naming the tool
calls left `unknown`, once, so its next move is a new model decision that checks their effects
first, never a replay.

### Agent API requests

Every request the runner sends to `/api/agent/*` for a `haus` command carries
`Haus-Dispatch-Id: <runId>:<toolCallId>:<seq>`. One layer over every mutating route keeps the
dispatch contract, with records in `agent_dispatches` keyed by Agent and dispatch id. It records
the dispatch `accepted` before the route runs and stores the response status and body after. A
repeat of a stored id returns the stored response and changes nothing. A repeat of an id whose
first request is still in flight waits for it. The same id with a different request body is
refused with `IDEMPOTENCY_KEY_REUSED`. An id still `accepted` with no live request, because the
Server stopped mid-request, turns `unknown` and answers `DISPATCH_OUTCOME_UNKNOWN`; the route
never runs again, and the Agent checks the effect before acting again. The header's run must be
the credential's run. Read routes ignore it.

The routes with their own keys (a message or claim `nonce`, a reminder `commandId`) keep them,
and the runner sets them from the dispatch id, so those mutations stay exact even across a Server
crash. A per-route transaction for every other route is not worth its cost while unknown is
terminal.

### MCP calls

A `tools.call` to a Server MCP tool carries its dispatch id. The Server records the call as
accepted before it contacts the upstream server, and a repeat of a known id returns the stored
result, waits for one still in flight, or answers `unknown` when the first attempt never
finished, without calling upstream again. MCP
tools are not idempotent, so a lost answer is never retried upstream.

## Invocations

Every machine tool call is one invocation, and an invocation is a machine dispatch. An `execute`
program makes one invocation per `browser` or `desktop` call. A `haus` command with a machine path makes one
per path.

### Operations

Every operation has the same timeout as Claude Code's Bash tool: 120 s by default and 600 s at
most (`invocationTimeoutMs`), counted from the moment the Computer starts it. A turn itself has no
time limit; Stop ends it.

| `operation.kind` | Payload |
| --- | --- |
| `bash` | `command`, `cwd?` |
| `edit` | one editor command, or one patch |
| `view-image` | `path` |
| `file-read` | `path`, `maxBytes` |
| `file-write` | `path`, `bytes`, `mode` |
| `browser` | `args` (today's allowlist) |
| `desktop` | `args` (an agent-desktop command, [Computer use](computer-use.md#command-classes)) |

`shell` maps to `bash`, with argv quoted into one command and `workdir` as `cwd`. A model's
`timeout` above the max is clamped and the result says so. The invoke frame's schema caps
`timeoutMs` at the same maximum, so a bad frame cannot hold a command past it.

### Lifecycle

1. **Request.** The runner records the dispatch as accepted in its ledger, then sends
   `invocation-request` with `runId`, `toolCallId`, `seq`, the operation, and the tool call's
   `computer` (an id or name) when it gave one. The Server keys it
   by `(runId, toolCallId, seq)`, so a resend returns the same invocation: a settled one answers
   its outcome again (without output, which the Server never keeps), and one still in flight
   answers once, when its result arrives.
2. **Route.** The Server mints the invocation id and resolves the target: the Computer that
   `computer` names, or the Agent's home machine when it names none
   ([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md)
   decision 4). It never falls back to the home. Before it records the row it runs the gate
   ([Computer use](computer-use.md#the-gate)): `not-found`, `no-access`, the computer use causes
   for `desktop`, then `offline` for no machine, a detached one, or one in update-required mode.
   A refusal is recorded `finished` with the resolved Computer id and its `refusal`, answered at
   once with the same text on every replay, and nothing is sent. A text result from a Computer
   other than the home starts with `[Ran on <name>]`.
3. **Send.** The Server records the invocation `sent`, then sends `invoke` to the Computer with
   the id, Agent, run, operation, and timeout clamped to the maximum. A send the
   socket refuses at that moment settles `offline`.
4. **Accept.** The Computer looks the id up in its ledger. A known id answers with what the
   ledger holds and never runs again. A new id is written to the ledger as `accepted` and synced
   to disk. Only then does the Computer send `invoke-accepted` and start the operation.
5. **Run.** An Agent's invocations run one at a time, in arrival order, after any drive pull in
   progress for that Agent. When a call's turn comes the Computer sends `invoke-started` and starts
   its timeout, and the Server relays `invocation-started` to the runner. A Computer that reconnects
   sends it again for a call still running.
6. **Result.** The Computer writes the result to the ledger, then sends `invoke-result`. The
   Server records the outcome, answers the runner with `invocation-result`, and confirms to the
   Computer with `invoke-result-ack`. The Computer resends every unconfirmed result on each
   connect.

### Outcomes

| Outcome | Meaning | The model sees |
| --- | --- | --- |
| `completed` | The operation finished. A non-zero exit is `completed` with its code. | The output and exit code |
| `failed` | The operation refused its input and changed nothing (no match for `old_str`, a bad patch, a missing file). | The refusal |
| `timed-out` | The timeout fired and the process group was killed. | The partial output and the timeout |
| `cancelled` | Stop or the turn's abort killed it, or it never started because its start deadline passed. | The partial output |
| `unknown` | Accepted or possibly accepted, with no result inside its window: the Computer crashed, disconnected, or answered too late. | It may or may not have run; check its effects before running it again |
| `offline` | The Server never sent `invoke`. Nothing ran. | The machine is offline; `haus` and `execute` still work |

The outcome text rides the tool result, never the prompt.

**Never twice.** No layer reruns an invocation. A Computer that starts with ledger entries in
`accepted` marks each `unknown` and reports it. The Server resends `invoke` for an
id it holds no acceptance for, and the ledger answers any id it has seen, so a lost
acknowledgement never runs a command twice. The model may choose to run a command again. That is
a new tool call and a new invocation.

**Unknown is terminal.** Once the Server records an invocation as `unknown`, from the Computer,
the windows below, or the runner, no path sends its `invoke` again. That includes a resend queued
for a reconnect: the Server drops every pending send for an invocation the moment it turns
`unknown`. An `invocation-request` that repeats its key gets `unknown` back. A result that already
exists still reconciles: the Server records a late `invoke-result` on the invocation (its
`late_outcome`, `late_exit_code`, and `late_result_at`), confirms it with `invoke-result-ack`, and
does not deliver it to the model or change the outcome the model saw. The run's execution
journal keeps the `unknown` the model saw, so the invocation record is the only place a late
result lands.

**Windows.** The Server is canonical: it decides `unknown`, and the runner relays that answer, so
the record never disagrees with what the model saw. It keeps one timer per open invocation
(`apps/server/src/agent-invocations/invocation-window.ts`):

- **Not accepted.** 60 seconds from the send (`invocationAcceptBoundMs`). A connected Computer
  accepts within milliseconds, so this covers a dropped socket and its reconnect.
- **Accepted, waiting its turn.** The wait costs the call none of its timeout. Every 60 seconds the
  Server checks that the Computer is still attached, and a call whose Computer is gone turns
  `unknown`. The whole wait ends at 30 minutes (`invocationQueueBoundMs`), three of the longest
  commands ahead of it.
- **Started.** Its timeout plus 30 seconds (`invocationGraceMs`), counted from `invoke-started`.

Past its window the invocation turns `unknown` and the runner gets that answer; a result after that
is late. A dropped socket does not change a started call's window. It adds the reconnect resend: a
reconnect inside the window resends unaccepted `invoke` frames and receives pending results. An
unaccepted invocation that was cancelled, or whose run has settled, is not resent: it gets
`invoke-cancel` and runs out its window, because only the Computer's ledger knows whether it ever
arrived. The PostgreSQL record decides every race between a result and a window, so exactly one of
them answers the runner.

**A call never starts after `unknown`.** Every `invoke` carries `notAfter`, the request time plus
the 30-minute queue bound, so a reconnect resend keeps the original deadline. The Computer checks
it, and marks the call started, right before it dispatches the operation, after the per-Agent queue,
the Drive hold, the offline hold, environment setup, and any worktree cleanup wait. A call past it
settles `cancelled` with "Cancelled before it started." and never runs. When a window turns a call
`unknown`, the Server also sends `invoke-cancel` with `dropIfNotStarted`: a call still waiting is
cancelled the same way, and a call already running ignores it, finishes, and its result is recorded
late. A Computer that was away gets the same cancel for every call that turned `unknown` inside the
queue bound, before the Server accepts its connection, so a call it held while offline is dropped
before it could start. The deadline is compared against the Computer's clock, so a skewed clock
moves it by the skew. A Server that starts turns every invocation still `sent` or `accepted`
`unknown`, because it keeps no operation to resend. An answer the runner socket cannot take waits in
memory and goes out when the runner attaches again.

The runner holds a backstop past that bound on its side. A drop of its own Server socket abandons
nothing: a start the Server resends for a run already running only re-acknowledges it, so the run
keeps its tools and its open invocations still receive their results. Each open invocation resolves
`unknown` on its own 5 seconds (`invocationRunnerMarginMs`) past the Server's bound: the queue bound
until `invocation-started` arrives, then its timeout plus the grace. When the runner reattaches it
sends every open `invocation-request` again, so a call the Server lost in its own restart answers
`unknown` at once instead of at the backstop. While the runner socket is up, the Server's answer
always arrives first, so the runner's timer fires only when no answer can arrive, and no tool call
waits forever. `haus` commands and `execute` programs end at their own timeouts, and their machine
paths and `browser` calls are invocations under the same bound.

### Cancellation

Stop, a fatal turn event, or the no-progress deadline makes the runner send `invocation-cancel`
for each open invocation of the run. The no-progress deadline is 15 minutes with no turn event,
whether or not a tool call is open; every tool call resolves well inside it. The Server forwards `invoke-cancel`. The Computer sends
`SIGTERM` to the process group, then `SIGKILL` after five seconds, and reports `cancelled` with
the output so far. A cancel for an id still waiting its turn removes it, reported `cancelled`
with "Cancelled before it started.". A timeout kills the group at once with `SIGKILL`, stopping
it first on macOS, as Pi does.
On reconnect the Server sends `invoke-cancel` for every open invocation whose run has settled.
When the shell exits, the Computer kills what is left of its process group before it reports
the result, as Claude Code's Bash tool does, so a `&` background job never outlives its
invocation or escapes its timeout and cancel. A process that leaves the group with `setsid`
survives, as it would in any shell, and Haus does not track it. Long-running work runs as a
background process.

A payload upload or download runs under the invocation's abort signal, so a cancel or timeout
during a transfer settles as `cancelled` or `timed-out` and the Agent's next invocation runs.

### Output limits

- Output to the model is the last 2,000 lines or 50 KiB, whichever is smaller, with a line naming
  what was cut. The full output stays on the machine at
  `agents/<agent-id>/runtime/invocations/<invocation-id>.log`, kept seven days, and the result
  names that path.
- `view` returns the first 2,000 lines or 50 KiB of text, with a line naming the `view_range` to
  read on. Images are capped at 5 MiB and sent unresized. PDFs are capped at 25 MiB, half the
  50 MiB attachment limit and under the 32 MB a Claude request takes, which leaves room for a
  document block if Claude models ever take one. The runner never sends the PDF itself to a
  model; it applies the text cap to the extracted text and the page bound to the images.
  `file-read` returns raw bytes up to its `maxBytes`, because it feeds `haus` commands rather
  than the model.
- Every frame stays under 1 MiB.

### Large payloads

One rule covers every handler. Bytes that would push a frame past 1 MiB never ride a frame. They
move through the existing streamed attachment upload (`attachment-upload-stream.ts`), and the
frame carries a reference: `{ kind: 'attachment', attachmentId, mediaType, sizeBytes, sha256 }`.

- **Results, machine to runner.** A Computer whose result payload is over the limit (an image
  from `view` or `view_image` up to 5 MiB, a PDF from `view` up to 25 MiB, a `file-read` for
  `attachment upload --path` or `image generate --reference`) streams the bytes to the Server
  under the invocation id with its Computer credential, then sends `invoke-result` with the
  reference. The runner reads the bytes with the run credential when the model or the `haus`
  command needs them. An attachment upload uses the reference as the attachment, with no second
  upload.
- **Payloads, runner to machine.** A `file-write` over the limit (`attachment view --output`,
  `image wait --out`, `trigger create|rotate --output`) uploads first, and `invoke` carries the
  reference. The Computer downloads it under the invocation id before it writes the file. A
  download that fails is the invocation's `failed` outcome, with nothing written.
- The Computer uploads with `PUT /computer/invocations/:invocationId/payloads`, its Computer
  credential as the bearer and the media type as `Content-Type`. The Server answers
  `{ attachmentId, mediaType, sha256, sizeBytes }`, and the Computer refuses an answer whose digest
  or size differs from what it sent. It downloads with
  `GET /computer/invocations/:invocationId/payloads/:attachmentId` and checks the digest and size
  before it writes. Bytes up to 700 KiB ride the frame as base64, which keeps the frame under
  1 MiB. R2 builds the Computer side, and R3 builds both routes on the Server.
- The runner reads a result payload with `GET /api/agent/invocation-payloads/:attachmentId`, its run
  credential as the bearer, and checks the digest and size against the reference
  (`readInvocationPayload` in `apps/runner/src/invocations/invocation-payload.ts`). The runner's
  invocation client swaps every attachment reference for its bytes before a tool sees the result, so
  `view` images and `haus` machine-path reads take one shape. The invocation stays open until its
  payload is read, so the download runs under the same window, and a cancel or Stop aborts it. A
  download cut off that way keeps the outcome the Server recorded and tells the model the bytes
  could not be read.
- The runner uploads with `PUT /api/agent/invocation-payloads?toolCallId=<id>&seq=<n>`, its run
  credential as the bearer and the media type as `Content-Type`
  (`uploadInvocationPayload` in `apps/runner/src/invocations/invocation-payload.ts`). The Server
  still mints every invocation id when the request arrives, so the upload binds to the dispatch
  key instead: the run and Agent come from the credential, and the tool call id and `seq` from
  the query. The runner's ledger records the dispatch `accepted` before the upload, so an upload
  is a dispatch's first effect and is never repeated. The Server answers the same
  `{ attachmentId, mediaType, sha256, sizeBytes }`, and the runner refuses an answer whose digest
  or size differs. A dispatch key holds one upload; a second answers 409. The upload runs under
  the `file-write` timeout and the tool call's abort signal. An upload that fails or times out
  settles the dispatch `failed`, and one the tool call's abort stopped settles it `cancelled`,
  with no `invocation-request` sent and nothing written.
- When the router mints the invocation for an `invocation-request` whose `file-write` carries a
  reference, it binds the upload with the same dispatch key to that invocation before it sends
  `invoke`. A reference that names no upload under that key (another run's, another Agent's, a
  different tool call's) binds nothing, so the Computer's download answers 404 and the
  invocation settles `failed` with nothing written.
- The reference is bound to its invocation and Agent, and only that invocation's run reads it.
  A payload is not an attachment to anyone else: `GET /api/agent/attachments/:id` answers 404
  for it, even for a later run of the same Agent, and an Agent cannot attach it to a message,
  so the App's attachment routes never reach it either. Bytes uploaded only to carry a payload expire with the invocation record. A webhook secret
  written through `--output` always rides the frame, which it fits, so it is never stored.

### Computer ledger

Each Agent's ledger is `agents/<agent-id>/runtime/invocations/` on the Computer: one
`<invocation-id>.json` per invocation with `{ invocationId, runId, operationKind, state,
acceptedAt, finishedAt?, outcome?, exitCode?, outputBytes, result?, confirmedAt? }`, written by
atomic replace (write, fsync, rename, fsync the directory). `result` is the `invoke-result` frame,
kept so a restarted Computer can resend a result the Server never confirmed. A record the Server
has confirmed is pruned after 24 hours, and a `.log` file after seven days. The operation and its
payload are never written to the ledger, and a `file-write` result never echoes its bytes, so a
webhook secret never reaches it.

The Server keeps `agent_invocations`: id, Agent, run, tool call id, `seq`, Computer, operation
kind, timeout, state, outcome, exit code, and timestamps, with no payload or output, unique by
Server, Agent, and dispatch key. Its states are `sent`, `accepted`, `finished` (with the outcome,
`offline` included), and `unknown`; `unknown` is terminal there, and a late result fills its
`late_*` columns only. It is evidence and routing, and the
execution journal remains the record of what the model saw. `agent_invocation_payloads` binds
each payload attachment to its invocation. A runner upload's row also carries its dispatch key
(Agent, run, tool call id, `seq`) and starts with no invocation until the router binds it.
Records keep the execution journal's 30-day window; the retention sweep deletes them with their
payload attachments and bytes, and deletes an upload never bound to an invocation 30 days after
it arrived.

## Inbox delivery

The Server delivers inbox items to the runner. The Agent frames move from the Computer socket to
the runner socket with their schemas unchanged: `start` and `notice` down, `ack`, `notice-ack`,
and `turn` up. Each inbox state keeps its meaning, read with "runner" for "Computer":
`accepted` when the runner acknowledges the run, `served`, and `seen` ([inbox](inbox.md)). The
inbox store, pending notices, and the seen ledger move to `/data/agents/<agent-id>/runtime/`.

A start reaches the runner whether or not the Agent's machine is online. The Server routes it by
the Agent alone, never by a Computer.

### Drive folder

Only a Captain has a `drive/` folder. A Task agent gets no Drive frame at all, at a run's start,
its settle, a Computer's reconnect, or a Machine change
([drive-folder.md](drive-folder.md#one-folder-per-writer)).

When a Captain's run starts and its machine is online, the Server sends `drive-pull` with the run
id to that Computer, which pulls as [drive-folder.md](drive-folder.md) describes. Invocations for
that Agent wait for it. When the runner reports the run settled with `turn`, the Server sends
`drive-push` with the run id, and the Computer pushes. A machine offline at either moment does
nothing then, and its next pull or push catches up from the folder's records.

## Logins

Agents' model logins are model connections, configured in the App and held encrypted by the
Server ([model-connections.md](model-connections.md)). The Server resolves each run's connection
into `runner-start.modelConnectionId` and sends the runner every connection over its socket. The
runner keeps them in memory, never in its environment or on disk. It runs ChatGPT and SuperGrok
device-code sign-ins for the App, and sends refreshed tokens back for the Server to store. A login
that fails mid-turn is a fatal `session-failure` with category `access`, and it marks the
connection failed.

`runner-inventory` reports the harnesses and the runner's model catalog as `runtimes`, in the
Computer inventory's shape: one runtime per model family (`claude-code`, `codex`, `grok-build`,
`gemini`, `openrouter`), each model with its label, context window, and reasoning efforts. The
catalog's model ids are curated in `apps/runner/src/model-catalog.ts`; labels, context windows, and
efforts come from Pi's model registry. On the runner loop the Server validates an Agent's runtime,
model, and effort against the last catalog the runner reported, kept in memory across a runner
reconnect, and `modelConnections.list` returns it as `runnerModels` for the App picker. A model
whose provider has no connection is still accepted; its turns fail with the connection message
until one is added. An Agent that creates another Agent passes on its own model; when the catalog no
longer offers it, the new Agent takes the first catalog model from the same provider, and the Server
logs the mapping. At the R4d flip the Server applies the same mapping to every Agent whose model the
catalog drops, logged per Agent.

## Protocol frames

R2 bumps `packages/haus-api/computer-protocol.json` for the frames it adds. R4 bumps it again
when it deletes the Agent-session frames, so a Computer still holding an Agent session store
never attaches after the cutover. An older Computer connects update-required.

**Computer protocol, added by R2:**

| Frame | Direction | Carries |
| --- | --- | --- |
| `invoke` | Server → Computer | `invocationId`, `agentId`, `runId`, `operation` (its bytes inline or an attachment reference), `timeoutMs`, `notAfter` |
| `invoke-accepted` | Computer → Server | `invocationId` |
| `invoke-started` | Computer → Server | `invocationId` |
| `invoke-result` | Computer → Server | `invocationId`, `outcome`, `exitCode?`, `output` (inline or an attachment reference), `truncated`, `logPath?` |
| `invoke-result-ack` | Server → Computer | `invocationId` |
| `invoke-cancel` | Server → Computer | `invocationId`, `dropIfNotStarted?` |

R2 bumps the protocol to 39 for these frames. Protocol 50 adds the required `notAfter` start
deadline to `invoke` and the optional `dropIfNotStarted` to `invoke-cancel`. Protocol 55 adds
`invoke-started`. Their schemas live in
`packages/haus-api/src/agent-invocations.ts`, and the three Server → Computer frames are members of
`agentCommandSchema`. R3's invocation router (`apps/server/src/agent-invocations/`) sends
`invoke`, and the Computer ingest chain hands it the three upstream frames.

**Computer protocol, added by R4b (version 43):** `drive-pull` and `drive-push`
(Server → Computer, `agentId`, `runId`, and `sessionGeneration`, in `packages/haus-api/src/agent-drive-sync.ts`). The
Server sends `drive-pull` beside each Captain's `runner-start`, and `drive-push` when the runner's `turn`
reports the Agent's active run, before settling it starts the next run. Each goes only to the
Agent's Computer when it is online, and the Computer ignores frames from an older session
generation than one it has seen. When the Computer reconnects, the Server sends `drive-pull` for
each Agent's active run, and for an Agent with no active run, `drive-push` for its last settled
dispatched run whose push has not closed. An active run gets no reconnect push, because a push
closes when it ends and the run's own push after it settles would then be refused
`PUSH_CLOSED`; that settle push sends any earlier leftovers too. An idle compaction's turn names
no dispatched run and a closed push takes no more files, so neither gets a reconnect push. Those
frames go out right after the bootstrap, before the connection carries any other frame.
Settling or stopping a run revokes its run credentials but not a `drive-sync` one, so a push
still landing the run's edits completes. The Computer mints its own
`drive-sync` credential for the run, which reaches only the Drive sync routes and expires in 15
minutes, runs D4's pull or push under the Agent's folder lock, and revokes the
credential. Its invocations for that Agent run under the same folder lock, so a machine tool never sees a
half-pulled folder and a sync never runs beside a tool; a cancelled invocation stops waiting.

**Computer protocol 45 (R4d-4).** The Computer no longer handles any frame below, and a Computer
that still does attaches update-required. The Computer report carries `agents: []`, and it no
longer sends `haus-agent-report`, since nothing on the machine owns Agent state.
The Computer keeps `agent-skill-import`, `agent-skill-file-request`, and
`agent-workspace-request`, which read an Agent's directory on that machine. D3 retires them where Drive replaces them. The
execution journal, its outline, and its uploader live in the runner
(`apps/runner/src/journal/execution-journal/`); the Computer no longer writes or uploads journals.

**Computer protocol 46 (C1).** `invoke` gains the `desktop` operation
([Computer use](computer-use.md)), so a Computer that cannot run agent-desktop commands attaches
update-required.

**Computer protocol 47 (computer use S1).** The inventory's `computerUse` gains
`permissionsMoved` ([macOS permissions](computer-use.md#macos-permissions)). Protocol 46 Servers
parse `computerUse` strictly and would reject the whole inventory, so only a protocol 47 Server
receives the field.

**Computer protocol 51 (ADR 0062 step 4).** `invoke` and `invocation-request` carry
`sessionGeneration`. `bash` gains `background`, and `process-read` and `process-kill` are new
operations. `task-archive` and `process-exit-ack` go down; `process-exit` comes up, resent on every
connect until acknowledged. The `desktop-busy` refusal is the Server's own and never reaches a
Computer.

**Computer protocol 52 (ADR 0062 step 7).** Every Worker and cloud agent frame goes: the
`worker-*` turn, observation, reconcile, held and close frames, `cloud-agent-capability-request`
and `-result`, and the inventory's `cloudAgentProviders` and `workerRuntimes`. A protocol 51
Computer attaches update-required.

**Computer protocol, removed by R4:** `start`, `notice`, `stop`, `ack`, `notice-ack`, `turn`,
`agent-activity`, `agent-thought`, `agent-execution-journal-records`,
`agent-execution-journal-ack`, `agent-restart`, `agent-configure`, `agent-background-work`,
`agent-stop-background`, `agent-subagent-wake`, `agent-subagent-wake-result`,
`agent-subagent-wake-retire`, `agent-idle-compaction`, and `server-runtime-settings`.
`cove-apply` and `cove-apply-result` already left with Cove (ADR 0059, Computer protocol 42), along
with `agent-configure`'s `factoryKind`. D3 retires `agent-skill-file-*` and `agent-workspace-*` where Drive
replaces them, and R4 deletes any that remain.

**Computer protocol, changed by R4:** `agent-reset` with `kind: 'full'` and `agent-retire` stay
and only clear the Agent's directory on that machine. A session reset no longer reaches a
Computer.

**Computer protocol, unchanged:** `browser-request` and `browser-result` for Browser settings,
`reminder-script`, inventory, disk, update, secrets, and heartbeat frames.

**Runner protocol.** The runner socket carries the Agent frames removed above, with the same
schemas, except the sub-agent and background-work frames, which are deleted. It adds
`invocation-request`, `invocation-result`, `invocation-cancel`, and `runner-inventory`. The runner
protocol has no version of its own, since the runner ships with the Server.

## Deleted with Workers

ADR 0062 step 7 deleted Workers: the Claude Code and Codex Worker drivers, `runtime/driver.ts`
and the connection, session, turn, and normalizer code under `runtime/` they built on, the Cursor
SDK provider, and Haus's own repo clones. R4d-4 had already deleted what only served Agent
sessions on Computers. Computers keep the invocation handler and ledger, the `drive/` folders,
agent-browser and Browser settings, reminder scripts, host skill discovery, the Claude Code and
Codex installs and inventory, and updates.

## Verification

| Contract | Guard | PR |
| --- | --- | --- |
| A crash after accepting and before the result reports `unknown` and never runs the command again | `apps/computer/src/invocations/ledger-crash.test.ts` | R2 |
| A resent `invoke` whose acknowledgement was lost returns the ledger's answer and runs nothing | `apps/computer/src/invocations/ledger-replay.test.ts` | R2 |
| Timeout and cancel kill the process group and return partial output | `apps/computer/src/invocations/run.test.ts` | R2 |
| A call held offline or queued until past its `notAfter` never runs, the expiry cancel drops a waiting call, a running call ignores it and still reports, and a wait longer than the timeout costs a call none of it | `apps/computer/src/invocations/start-deadline.test.ts` | Protocol 50 |
| A Computer that restarts after recording `unknown` answers every resent `invoke` with `unknown` and never runs it | `apps/computer/src/invocations/ledger-crash.test.ts` | R2 |
| An Agent with no machine, a detached one, or one in update-required mode gets `offline` at once, recorded and with nothing sent, and a turn with only `haus` calls completes | `apps/server/test/agent-invocations-offline.test.ts` | R3 |
| After an acknowledgement is lost and the Computer reconnects, an invocation already `unknown` is never sent again, a connected Computer that answers past the grace gets the drop-if-not-started cancel and leaves it `unknown` as the runner saw it, and a late result is recorded without reaching the model | `apps/server/test/agent-invocations-unknown.test.ts` | R3 |
| An invocation is sent once with its clamped timeout and its `notAfter`, its result is recorded, answered, and acknowledged, a repeated key sends nothing, a cancel reaches the Computer, and a reconnect resends unaccepted `invoke` frames and cancels a settled run's | `apps/server/test/agent-invocations-routing.test.ts` | R3 |
| A call that waits past its own timeout still runs and answers, one never started ends `unknown` at the queue bound, and one whose Computer is gone ends `unknown` and is dropped before that Computer attaches again | `apps/server/test/agent-invocations-queue.test.ts` | Protocol 55 |
| A payload is stored and read only under its invocation and Computer, its digest and size match, a run reads only its own invocations' payloads, and no general attachment route reads or attaches one | `apps/server/test/agent-invocation-payloads.test.ts`, `apps/runner/src/invocations/invocation-results.test.ts` | R3 |
| A result or write over 1 MiB moves as an attachment reference, and no frame exceeds 1 MiB | `apps/computer/src/invocations/large-payload.test.ts` | R2 |
| A runner upload binds to its dispatch key, a 2 MiB `haus` write reaches the machine through the Computer download with a matching digest, and another run, tool call, or Agent can neither bind nor read it | `apps/server/test/agent-invocation-uploads.test.ts`, `apps/runner/src/haus/haus-cli.test.ts` | R3c |
| `view` of a PDF returns `application/pdf` bytes by its magic bytes, streams one over 5 MiB, refuses one over 25 MiB or grown past it after its stat, and refuses a FIFO without waiting | `apps/computer/src/invocations/editor-pdf.test.ts` | R3c |
| The runner gives Pi and Claude models a PDF's paged text plus images of exactly its scanned and figure pages, `view_range` selects pages and returns each one's image, and the image bound names the pages it left out, a range reads only its pages, the page cap refuses, and the timeout and a stop settle a render promptly | `apps/runner/src/tools/pdf-view.test.ts`, `pdf-view-bounds.test.ts`, `pdf-limits.test.ts` | R3c |
| A page image draws text set in a standard font the PDF does not embed from PDF.js's own font data, not the host's | `apps/runner/src/tools/pdf-view.test.ts` | R3c |
| An SDK MCP tool result cannot carry a PDF to Claude, so Claude gets text and page images | `apps/runner/src/claude/claude-pdf-live.test.ts` (live) | R3c |
| A lone `haus` command runs on the runner, and a composed one is refused with `HAUS_NOT_ALONE` | `apps/runner/src/haus/haus-command.test.ts` | R3 |
| A `haus` path argument never reads the runner's disk: workspace commands are refused, path flags read the machine, and every CLI command is classified | `apps/runner/src/haus/haus-cli.test.ts`, `command-access.test.ts` | R3 |
| A runner crash after recording a dispatch accepted reports `unknown` and never sends it again | `apps/runner/src/dispatch/dispatch-ledger-crash.test.ts` | R3 |
| A run a crashed runner left accepted settles `runner-crashed` without relaunching, with output when it dispatched anything, and the next turn names its unknown tool calls | `apps/runner/src/turn/crash-recovery.test.ts`, `turn-input.test.ts` | R3 |
| A draining runner takes no new start, lets a running turn finish, cuts it at the limit, and never outlasts the container's grace | `apps/runner/src/drain-runner.test.ts`, `drain-limits.test.ts` | Runner drain |
| A runner that attaches while draining gets no queued work | `apps/server/test/runner-delivery.test.ts` | Runner drain |
| A runner that does not name a feature is never sent it, and the work it cannot take waits without holding anything else up | `apps/server/test/turn-cut-older-runner.test.ts`, `agent-invocations-queue.test.ts` | Runner drain |
| A continuation never crosses into a new session, and the messages waiting behind the cut turn still arrive | `apps/server/test/turn-cut-new-session.test.ts` | Runner drain |
| A cut turn continues once on its own session, a command it had open is not sent again, a third crash in a row stops and tells the person, and a turn a person stopped never continues | `apps/server/test/turn-cut-delivery.test.ts`, `apps/runner/src/turn/turn-continuation.test.ts` | Runner drain |
| A first turn that fails or is killed keeps its session for the next turn | `apps/runner/src/turn/session-keeping.test.ts`, `apps/runner/src/claude/claude-session-keeping.test.ts` | Runner drain |
| A repeated `Haus-Dispatch-Id` on a mutating Agent API route returns the stored result and mutates nothing; one with a different body is refused with `IDEMPOTENCY_KEY_REUSED` | `apps/server/test/agent-api-dispatch-id.test.ts` | R3 |
| A repeated MCP dispatch id never calls upstream twice | `apps/server/test/mcp-dispatch-id.test.ts` | R3 |
| A turn stuck on an open tool call trips the no-progress deadline | `apps/runner/src/turn/observe-turn.test.ts` | R3 |
| A start resent after a runner reconnect reattaches the running run, its open invocation is asked for again and still resolves, and an invocation never answered resolves `unknown` at the queue bound plus the margin | `apps/runner/src/server-link.test.ts` | R3 |
| While the runner socket is up, the Server's answer at or just past the timeout plus the grace is what the model sees, never a runner-decided `unknown`, and that window counts from the call's start | `apps/runner/src/invocations/invocation-window.test.ts` | R3 |
| The runner socket refuses a wrong token, a start reaches the runner with a working run credential while the Computer is offline, and settle, Stop, and reconnect behave as on Computers | `apps/server/test/runner-socket-auth.test.ts`, `runner-delivery.test.ts`, `agent-invocations-offline.test.ts` | R3 |
| The runner cannot import Server or PostgreSQL modules, and Computer code makes no model calls | `scripts/lint/haus-rules/runner-boundary.cases.mjs`, `computer-no-model-calls.cases.mjs` | R3 |
| The SDK runs with native tools off and only `mcp__haus__*` tools reachable | `apps/runner/src/claude/claude-tools-live.test.ts`, `claude-driver-live.test.ts` | R3 |
| `web_fetch` turns HTML into Markdown, caps redirects, size, and time, refuses a non-public address at every hop, connects only to the address it vetted when the host rebinds, and describes a non-text body without its bytes | `apps/runner/src/web/web-fetch.test.ts`, `web-fetch-rebinding.test.ts`, `public-address.test.ts` | R3c |
| Hosted search reaches the ChatGPT plan and xAI requests, Gemini's grounded request carries only `googleSearch` and survives a hung redirect or a malformed chunk, citations reach the turn events, a connection with search off sends no hosted tool and its Agent hears that search is not configured, and the switch changes the Pi launch fingerprint | `apps/runner/src/pi/pi-web-search.test.ts`, `pi-openrouter-search.test.ts`, `pi-driver.test.ts`, `pi-grounded-search.test.ts`, `vendor/pi-web-search/grounding-redirects.test.ts`, `apps/runner/src/web/web-search.test.ts` | R3c |
| A stopped or failed request drops its hosted searches, and a stopped turn reports none in the next turn | `apps/runner/src/pi/pi-hosted-search-turns.test.ts` | R3c |
| Each provider's native search answers a live turn | `apps/runner/src/pi/pi-web-search-live.test.ts` (`HAUS_RUN_LIVE_RUNNER_PI_SEARCH_TEST=1`) | R3c |
| Ported Pi tools keep their upstream behavior | Ported upstream tests, listed in `pi/PROVENANCE.md` | R2 |
| The ported Codex patch grammar keeps its upstream behavior | Ported upstream tests | R5 |

The two Server rows moved from R2 to R3. Offline answers, invocation records, and the grace that
turns a lost invocation `unknown` are Server routing, and R3 builds that routing with the runner
socket. R2 owns the Computer half and the shared protocol types, and ships the outcome texts
(`invocationOutcomeNotices`) that R3's offline and unknown answers use.

Each harness gets replay fixtures captured from the real SDK and Pi, scrubbed and committed, as
the native drivers have. Live proof follows the plan: with every Computer offline an Agent
answers a DM and dispatches nothing to a machine, and with its Computer online it runs `bash`
there and edits a file in `drive/`. The perf gate is time to first token, trunk against head,
20 interleaved runs, failing above 20 percent slower.
