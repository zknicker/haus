---
status: accepted
summary: The Chat transcript is human conversation only, with no Server-authored or hidden rows. The agent inbox is the one agent-only lane. A fire, assignment, or session reset that matters to a person shows on the content it explains, such as the cause badge on an Agent's avatar, never as a log line.
read_when:
  - adding any delivery only an Agent should see, or proposing a Server-authored Chat message
  - changing what a Reminder, Trigger, assignment, or session reset writes to a Chat
  - changing agent inbox item kinds, their identities, or their delivery lifecycle
  - changing message provenance, `--cause`, or the cause badge
---

# ADR 0026: The Transcript Is Conversation; the Agent Inbox Is the Agent's Lane

## Context

Reminder fires, Trigger fires, assignment receipts, and session rotations were once written into
Chats as Server-authored messages, some hidden from people by audience filters on the transcript,
search, the Chat list, and unread counts. A message a person cannot see, or that no participant
said, made every reader filter. Raft draws nearly the same line Haus draws here: durable chat
rows are human-readable, and agent-only work rides a typed inbox.

## Decision

**The transcript is human conversation.** Every `chat_messages` row has a human or Agent author,
and everyone who can read the Chat can read every row. There is no audience or visibility column,
no Server-authored row, and no filter that hides a message from the transcript, search, the Chat
list, or unread counts.

**The agent inbox is the only agent-only lane.** `agent_inbox` items have a stable identity,
carry their rendered envelope, and move through one lifecycle: queued, accepted, served, seen. A
kind that skips the lifecycle replays on every wake, so there are no exceptions.
[specs/inbox.md](../../specs/inbox.md) lists the kinds and is the contract.

**People see agent-only facts on the content they explain.**

- **An automation fire** shows as a cause badge on the answering Agent's avatar. Hovering
  previews the automation, and pressing opens it while it exists. The Agent attributes its answer
  with `haus message send --cause <fireId>`. When it does not, the Server infers the cause only
  when that fire was the only thing offered to the run and the message landed in the fire's
  anchor Chat.
- **An assignment** shows on the Issue it assigns.
- **A session reset** shows nowhere in the transcript. The rotation record and the
  `session_generation` stamped on each Agent message are execution lineage.

## Consequences

- A fire the Agent does not answer, an assignment it never mentions, and a reset before its next
  message leave the transcript untouched. Fire history is the record; the message is the outcome.
- Proposing a Server-authored Chat message is proposing a new author, which the schema refuses.
- `message_causes` stores one cause per message: kind, automation, fire, whether it was
  `explicit` or `inferred`, and a snapshot. The automation and fire ids carry no foreign key, so
  deleting the automation archives the badge instead of removing it.
- `--cause` is validated: the fire must exist on this Server and belong to an automation the
  sending Agent owns.
- No `message.created` event accompanies a fire, an assignment, or a rotation, because nothing is
  written.
