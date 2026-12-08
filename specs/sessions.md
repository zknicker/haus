---
summary: Agent sessions contract. One persistent runtime session per agent spanning every chat it is in; one turn at a time; stop, stall, and failure semantics; Task sessions (ADR 0062); when a session rotates; instruction and memory updates in place; context snapshots; generations; and discretion.
read_when:
  - changing what a session or turn is, or when a session rotates or resets
  - changing how a Captain's one session spans its Project, its Captain chat, and mentions
  - changing Task sessions, their parking, archive, or unarchive on a fresh generation
  - changing instruction updates, MEMORY.md receipts, or context snapshots
  - changing discretion guidance
---

# Sessions

One agent owns one persistent runtime session spanning every chat it participates in. Channels,
DMs, Captain chats, and Tasks are routing surfaces, never session boundaries. Different agents are
fully isolated. Normative per [ADR 0011](../docs/adr/0011-agents-own-one-global-session.md) as
amended by [ADR 0014](../docs/adr/0014-cli-is-the-agents-only-output-channel.md). Delivery,
cursors, and notices are [inbox](inbox.md); capacity and warm processes are
[runtime drivers](runtime-drivers.md#capacity).

## Product boundary

- A chat is the durable conversation container.
- An agent seat is one agent's participation in one chat: membership, addressing, authorship.
  Seats do not own sessions.
- A session is the agent's one main execution context, backed by opaque engine resume state.
  Every turn runs in it; there are no heartbeats or dreams
  ([ADR 0065](../docs/adr/0065-memory-is-an-index-and-a-tidy-pass-keeps-it-one.md)).
- A turn is one execution inside the session, anchored to the session, never to a chat. Its output
  is whatever the agent sends through the `haus` CLI.

## Attention

- One turn at a time per agent, across all chats.
- An idle wake starts one notice-only turn; a busy agent gets the same content-free notice in its
  live turn. Bodies stay out of context until an explicit pull ([inbox](inbox.md)).
- A pull request change or a crew finish is the typed concrete exception: its recipient gets a
  continuation carrying the item. A busy agent gets only the notice and the item next turn.
- A fresh session with no pending delivery starts with `Start.`. After a reset the recovery line
  comes first. A newly created Agent gets Raft's one-time instruction to introduce itself in
  `#all`, queued as one wake that rides its first Chat run (ADR 0028).
- A warm process is reused only when runtime, native conversation, and launch fingerprint all
  match; otherwise a fresh process resumes the same conversation.
- A failed turn destroys its runtime session but keeps the stored resume state.
- A turn that emits nothing for 15 minutes with no tool call in flight (`turnNoProgress`) is
  interrupted, keeps its resume state, and settles as a retryable `timeout`, so a turn that always
  stalls backs off and then pauses wakes instead of looping.
- A Stop or Restart during startup settles as interrupted, never as a resume failure.

### Stop

- Stop interrupts the live turn and persists the stopped state. Inbox items keep accumulating but
  cannot wake the Agent. A human Start resumes the current session and re-offers pending work.
- A stopped turn is abandoned, never continued. The runner waits up to `turnSettleBoundMs` (20
  seconds) for it to wind down and parks the idle session.
- The stopped run's unseen items return to the queue, so Start re-offers the triggering message.
  The resumed prompt says Haus interrupted the previous turn, because the runtime transcript
  records the cancelled tool call as the user declining it.
- A runtime that ignores cancellation fails the turn instead, keeping the last idle resume state.

## Task sessions

A Task is a hidden agent of kind `task` ([tasks](tasks.md#captains-and-the-captain-chat)), so
everything above holds per agent. What differs:

- **One chat.** A Task hears only its own chat: people's posts, its Captain's sends, other Tasks'
  `haus task send`, its reminders, its pull request wakes, and its process exits. Never a Project,
  a Captain chat, or `#all`.
- **Fresh context.** Its first turn starts on the Task instructions, rule stack, and brief
  ([tasks](tasks.md#what-a-task-reads)). No `MEMORY.md`, no own skills beyond the managed set, no
  greeting.
- **Parking.** Its warm process parks after about 5 minutes idle, not 60
  ([runtime drivers](runtime-drivers.md#session-kinds)).
- **Archive ends it without retiring the agent.** Archive bumps the generation (reason `archive`)
  and deletes the session; the agent id stays usable ([tasks](tasks.md#archive)).
- **Unarchive starts fresh.** It bumps the generation again (reason `unarchive`). The next turn
  starts from the Task input plus a bounded replay of recent chat messages, the brief, and the
  linked Issues' current state. Any fresh Task session rebuilds the same way.
- A Task keeps the model it started with. Session and Full reset are Captain actions only.

A Captain's session spans its home Project, its Captain chat, chats that @mention it, and its
crew's finished turns. Moving its home does not move its Captain chat.

## Rotation and reset

Sessions never rotate for age or idleness. A new session starts only on:

1. **Runtime or model switch.** The next turn starts fresh; workspace, memory, and identity persist.
2. **Resume recovery.** When the runtime reports its stored session missing or rejects the replay,
   the runner starts a fresh generation. Only specific runtime evidence counts; a network, auth,
   rate-limit, or timeout failure is an ordinary turn failure that keeps the session. The recovery
   is visible in activity and tells the Agent to recover from Haus history and `MEMORY.md`. If the
   cold start also fails, the Agent goes offline with an error.
3. **Manual action** in the Agent profile. Restart resumes the current session. Session reset
   gives fresh context and keeps the workspace, memory, and skills. Full reset also wipes the
   Agent's Drive area and workspace and reseeds the factory files ([workspace](workspace.md#lifecycle)).
   Session and Full reset rotate the agent token; Restart does not.

Effort changes apply next turn without rotating. Managed instruction or bootstrap drift never
rotates; it parks, refreshes, and resumes the same conversation. Applied fingerprints persist only
after the refreshed turn succeeds.

### Instruction updates

The standing prompt is launch state: the runner composes it each turn and sends it as the
request's one system prompt, never a conversation message. A changed prompt replaces the old one
next turn, in place, with the conversation kept.

- Claude: instructions are part of the warm-process launch key, so a change relaunches with
  `resume`. The prompt is sent with `snapshot: false` so Claude Code never records and resends a
  stale copy.
- Pi: every model runs with `supportsMidConvoSystemMessages: false`, so all system entries fold
  into one leading prompt holding the current text (`apps/runner/src/pi/pi-models.ts`).
- Nothing about instructions rides the turn input.

`MEMORY.md` does ride the turn input, behind a receipt ([workspace](workspace.md#memory)).

Haus Agent SemVer is a release receipt over those fingerprints. A version becomes current only
after a successful turn; failure keeps the prior version and is visible.

## Context

After every turn that settles with its session alive, the runner sends an `agent-context` frame
(`packages/haus-api/src/agent-context.ts`): the model window, `compactAtTokens`, tokens in use, and
five sections in fixed order (system prompt, tools, skills, rules and memory, conversation).

- Claude reports from the SDK's accounting (`source: harness`); the runner moves its estimates of
  skills and rules-and-memory into their rows so the total stays the harness's count.
- Pi reports the window, its effective compaction policy (`piCompactionPolicy`), and measured rows
  (`source: measured`). With compaction off, the threshold is the whole window.
- The Server keeps one snapshot per Agent, drops one from a retired generation or older than the
  stored one, and announces `agent.onContextUpdated`. `agent.context` is null until the current
  generation reports.
- After an idle compaction, the runner reports again for the parked Claude session with rules and
  memory counted as gone. A turn that claims the session waits for that read.

## Generation in the transcript

`agents.session_generation` is the current generation, and one `agent_session_rotations` row
records each rotation with its reason. The Server stamps the sending run's generation on every
Agent message (`ChatMessage.sessionGeneration`). A rotation writes nothing to any Chat (ADR 0026);
it is execution lineage, not conversation.

## Knowledge and discretion

An agent's knowledge is its own: anything learned in one chat may inform another. There are no
trust domains. The prompt teaches discretion: what was shared in a DM was shared with the agent,
not every room. The Captain chat is visible to everyone on the Server, and person-to-person DMs
never reach an agent. Hard isolation is a separate agent. Don't tell an agent what you wouldn't
tell everyone who can talk to it.

## Non-goals

- Per-chat model overrides.
- Forking a Captain's session. A Task is a separate agent, not a fork.
