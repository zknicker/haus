# Chat Timeline And Turn Evidence

The chat timeline is the conversation. Agent execution is evidence at agent
level. They are separate models with separate contracts, and they never mix
in one projection. Amended by
[ADR 0014](../docs/adr/0014-cli-is-the-agents-only-output-channel.md): agents
speak only via `haus message send`, so the timeline carries no turn-shaped
rows at all.

## Product Expectations

- A chat reads like a conversation between participants, and nothing else. Every row is
  authored by a human or by an Agent — there are no Server-authored rows and no
  `system_author` — and every row is readable by every human who can read the Chat. A task
  assignment, an automation fire, and a session rotation are agent inbox items or durable
  records, never timeline rows (ADR 0026).
- What a human needs to know about those facts rides the message they explain: the task
  chip for an assignment, and the cause line above the message for an automation fire
  ([automation-provenance.md](automation-provenance.md)). Both are attached to a message;
  they are never units of their own. A session rotation shows nowhere in the transcript.
- An agent message is an explicit send, immutable once committed. There are
  no edits, no streamed replacements, no silent-turn placeholders.

## Timeline Contract

- The chat timeline projection (`chat.log.list`) returns conversation units
  only: human and Agent messages with their attachments, and date boundaries.
- Execution rows — tool calls, reasoning, narration, turn lifecycle —
  never appear. There are no work groups, no streaming message states, no
  per-turn response rows.
- The one exception is a Task chat (see [Task run steps](#task-run-steps)): the App draws the
  Task's own run steps between the timeline's units. They come from the execution journal, not
  from `chat.log.list`, so the timeline contract itself is unchanged.
- Every timeline unit renders at its natural size; the timeline never
  contains units that render empty.
- The timeline is append-only from the reader's seat: a new unit only ever
  appears at the end, and no unit ever moves.

## Execution Evidence

- Summarized turn evidence anchors to the Agent's real `runId` and surfaces in Agent Activity
  History. Agent-authored messages retain that run identity so their Turn Details drawer can show
  the same access-safe summary.
- Server Owners and Admins may explicitly request the run's synced execution journal from Turn
  Details. Opening a Captain chat, a Channel, or a DM never performs that read.
- Outside Task chats, execution rows never become transcript units. The drawer is inspection UI
  attached to a durable message, not part of the conversation projection.

## Task Run Steps

A Task chat is a raw coding session (ADR 0062), so it shows the work as it happens, the way a
coding agent's terminal does. Captain chats, Channels, and DMs feel like talking to a person and
keep their steps hidden.

- Each run of the Task's own agent renders as one steps block: a stock HeroUI Pro
  `ChainOfThought` of `ChatTool` rows, one per tool call or thought, each with its label, status,
  and duration, and its output closed until opened.
- A run with an agent message, running or settled, sits inside that message's turn, under the
  agent's name and directly above the run's first message, matched by `runId`, so nothing moves
  when it settles. Settled, it is folded to `N steps · duration` and expandable; a failed run's
  fold names the step it failed at. A run that finished cleanly with no steps, or whose outline
  the Server no longer holds (30-day retention), draws nothing.
- A settled run with no message sits after the message that woke it, before the next one. When
  that next message is a person's follow-up that would merge with the previous one, the Task chat
  splits the two so the run lands between them (the `turnBreaks` transcript slot).
- A running run with no message yet trails the transcript, open, its newest step shimmering, and
  streams in from `agent.onExecutionJournal` change notices. It is there before the run's first
  record syncs, as `Working`.
- Opening a Task chat reads one batched `agent.executionOutlines` for the loaded settled runs. A
  run's full journal is read only while it runs or after someone expands it.
- The App lists a Task's runs from the Task agent's `agent.turns` (settled, newest 50) plus
  `TaskDetail.activeRunId`, which `task.onUpdated` refreshes when a run starts or settles.
- Anyone who can read the Task chat can read that Task agent's journal, outlines, and change
  notices ([ADR 0048](../docs/adr/0048-execution-journals-sync-to-the-server.md) amendment).
  Captain journals stay Owner and Admin only.
- Live agent state (busy dot, current activity text) is presence
  ([presence.md](presence.md)), agent-scoped. The typing strip above the composer is the one
  Chat-scoped live signal, and it sits outside the timeline
  ([ADR 0035](../docs/adr/0035-chat-engagement-shows-as-typing.md)).

## Boundaries

- Runtime owns both models: canonical messages and durable turn records.
- The server exposes them through separate procedures with separate
  schemas.
- External frontends consume the timeline contract without needing volatile composition state.
