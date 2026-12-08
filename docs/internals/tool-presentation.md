---
summary: How the App presents turn activity from durable Server evidence and synced execution journals. Summary versus detail, Task run steps, the turn trace model, row labels, and the rules that keep untrusted payloads safe.
read_when:
  - changing turn activity rows, the turn-details drawer, or the Agent Activity tab
  - changing execution-journal presentation or access
  - changing the run steps a Task chat shows inline
  - adding presentation for a new tool kind
---

# Turn activity presentation

Haus Server owns the product timeline. The runner records the detailed execution journal of every
run and syncs it to the Server ([ADR 0048](../adr/0048-execution-journals-sync-to-the-server.md)).
The App presents both through its own transcript contract and never calls the runner or a
Computer.

## Data paths

- Messages and semantic turn activity come from Server reads, projected by
  `features/servers/chat/` into `features/chats/transcript-contract.ts`. Transcript components
  render only that contract.
- `hooks/members/use-turn-journal.ts` is the one owner of journal reads. It asks the Server for one
  run while a detail surface is open and the viewer may see it. A live run re-reads on that run's
  `agent.onActivity` and `agent.onExecutionJournal` events, never on a timer. It bypasses React
  Query on purpose: a journal is neither canonical collaboration state nor a durable cache entry.
- The Server enforces journal access (`requireExecutionEvidenceAccess`): Owners and Admins for any
  Agent, and every reader of a Task chat for that Task's agent.

## Summary and detail never converge

**Summary** is the one-verb line (`Thinking…`, `Ran a command`, `Sent a message`) in the
transcript, hover cards, and Inbox. **Detail** is `features/turn-trace/`: one chronological column
of reasoning blocks and tool calls, shown in the turn-details drawer and the Agent Activity tab.
Keep them separate. Merging them either buries the transcript in tool noise or strips the trace of
its evidence.

`turn-trace-model.ts` builds the column. Server semantic verbs stay out, because the journal
already shows the work they summarize. The one exception is `received_message`, which no journal
holds. `turn-trace-view.ts` groups the column into steps: folds, Haus bookkeeping, thoughts,
parallel lanes, and sub-agents.

- Tool kind and bookkeeping come from `@haus/api` (`readExecutionToolKind`,
  `isExecutionBookkeeping`), shared with the journal outline, so an unread turn's overview colors
  match an opened one.
- A sub-agent is a call the harness reported with `subagent` metadata, never a guess from a wire
  name. Calls nest under it by `parentToolCallId`. An orphan or a cycle stays top level, so no
  evidence hides.
- A failed call states its normalized `failure` (message and exit code), never the transport
  payload. An interrupted call stopped because the turn ended, so it settles quietly with a stop
  mark.
- A step whose start and end arrived together shows no duration, because there is no real span to
  state.

The trace's visual grammar (grid, rails, micro labels, motion) lives in `.design/guidelines.md`
under **Turn trace**.

## Task run steps

A Task chat is the one transcript that shows run detail inline
([chat-timeline.md](../../specs/chat-timeline.md#task-run-steps)). Captain chats, Channels, and
DMs never do.

`features/tasks/conversation/` places each run through three generic `ChatTranscript` slots that
only `TaskConversation` fills. The slot functions are module-level and the runs arrive through a
Task context, so transcript rows stay memoized. Folded headers come from one batched
`agent.executionOutlines` read. A run's journal is read only while it runs or after someone opens
it, and `features/tasks/run-steps/` builds on the same `buildTurnTraceView`, so Task steps and the
turn trace always label work the same way.

## Row labels state what the Agent did

A row names the action, not the command a harness typed.

- `turn-trace-shell-label.ts` unwraps the shell wrapper, reads a compound script as its most
  meaningful command, and names a pipeline by its purpose (`Counted files in packages`).
- A real `haus` command reads as the product action from its parsed arguments
  (`turn-trace-haus-command.ts`): `Sent a message to #product`, `Sent a message to DM` (never the
  peer's name), `Claimed a task`. A `haus message send` opens to the message itself, with the
  command behind a closed `COMMAND` section.
- `haus image generate` and `haus image wait` are image steps, not bookkeeping
  (`turn-trace-haus-image.ts`). Activity parses the CLI output today.
- A titled reasoning summary names its row by the title. Untitled reasoning reads `Thought`.

## Rules

- History stays useful without detail. A missing journal degrades the trace to its semantic events
  and says why. It never hides the transcript or the events it has.
- The App sends Server, Agent, and run identity only. It never chooses a runtime URL, token,
  session, or runtime chat id.
- An instruction refresh is durable semantic activity (`Updating instructions…`,
  `Updated instructions`, `Failed to update instructions`) and exposes only the outcome.
- Tool payloads are untrusted. A body reads them through `turn-trace-values.ts`, degrades to JSON,
  and clamps text by character (`clampTraceText`, `clampTraceValue`) before any code block or diff,
  because a line-count fold does not bound one unbroken line.
- Reasoning bodies render through `ReferenceMarkdown`, the message renderer with no raw-HTML pass.
- The journal stores paths relative to the Agent's workspace. The runner rewrites every uploaded
  string the same way, sub-agent calls included (`journal-record-presentation.ts`).
