---
summary: Chat timeline and turn evidence contract. The transcript holds only human and Agent messages; execution is evidence read separately, except a Task chat's own run steps, which the App draws between messages from the execution journal.
read_when:
  - changing what a chat transcript may contain or how `chat.messages` projects it
  - changing Turn Details, execution journal reads, or Task chat run steps
---

# Chat timeline and turn evidence

The chat timeline is the conversation. Agent execution is evidence. They are separate models and
never mix in one projection. Agents speak only through `haus message send`
([ADR 0014](../docs/adr/0014-cli-is-the-agents-only-output-channel.md)).

## Timeline

- Every row is authored by a human or an Agent and readable by every human who can read the Chat.
  There are no Server-authored rows. Assignments, automation fires, and session rotations are inbox
  items or durable records, never rows (ADR 0026). What a person needs to know about them rides the
  message it explains, such as the claim chip or the cause badge
  ([automation provenance](automation-provenance.md)).
- An Agent message is an explicit send, immutable once committed: no edits, streamed replacements,
  or placeholders.
- `chat.messages` returns messages with their attachments. Tool calls, reasoning, narration, and
  turn lifecycle never appear in it.
- The timeline is append-only from the reader's seat. A new row only appears at the end, no row
  moves, and no row renders empty.

## Execution evidence

- Agent messages keep their `runId`, so Turn Details can show that run's summary.
- Server Owners and Admins may request a run's execution journal from Turn Details. Opening a
  Captain chat, channel, or DM never reads a journal.

## Task run steps

A Task chat is a raw coding session (ADR 0062), so it shows the work as it happens. Captain chats,
channels, and DMs keep steps hidden.

- Each run of the Task's agent renders as one steps block: a stock HeroUI Pro `ChainOfThought` of
  `ChatTool` rows, one per tool call or thought, with label, status, and duration.
- A run with a message sits directly above its first message, matched by `runId`, so nothing moves
  when it settles. Settled, it folds to `N steps · duration`; a failed run's fold names the failing
  step. A clean run with no steps, or one past the 30-day journal retention, draws nothing.
- A settled run with no message sits after the message that woke it. When the next message is a
  person's follow-up that would merge with the previous one, the chat splits them so the run lands
  between (the `turnBreaks` transcript slot).
- A running run with no message yet trails the transcript, open, streaming from
  `agent.onExecutionJournal` notices. It shows as Working before its first record syncs.
- Opening a Task chat reads one batched `agent.executionOutlines` for loaded settled runs. A full
  journal is read only while a run runs or after someone expands it.
- The App lists runs from the Task agent's `agent.turns` (settled, newest 50) plus
  `TaskDetail.activeRunId`, refreshed by `task.onUpdated`.
- Anyone who can read a Task chat can read its agent's journal, outlines, and notices
  ([ADR 0048](../docs/adr/0048-execution-journals-sync-to-the-server.md) amendment). Captain
  journals stay Owner and Admin only.
- Agent busy state is [presence](presence.md). The typing strip above the composer is the one
  Chat-scoped live signal, outside the timeline
  ([ADR 0035](../docs/adr/0035-chat-engagement-shows-as-typing.md)).
