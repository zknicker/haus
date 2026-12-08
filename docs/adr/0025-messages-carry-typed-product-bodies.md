---
status: accepted
summary: Every transcript item is one authored Message with meaningful immutable content. A Server-validated body kind (`text`, `agent-created`, `decision`, `decision-reply`) may project one lifecycle-rich record; mutable state lives in that record, never in the Message.
read_when:
  - changing Message storage, contracts, search, delivery, or rendering
  - adding a body kind or another native Message presentation
  - deciding whether a card or product record is a Message
---

# ADR 0025: Messages Carry Typed Product Bodies

## Context

Structured transcript items (Agent creation, Decisions) need lifecycle state that changes after
the message is written. Embedding that state in the Message, or keeping a parallel transcript
store, makes every client merge two sources.

## Decision

Every transcript item is one authored Message with stable identity, placement, sequence, and
meaningful immutable content. A Server-validated body kind may project one lifecycle-rich record.
A card is presentation with no durable identity or state of its own.

- `chat_messages.body_kind` is the discriminator. Today it is `text`, `agent-created`,
  `decision`, or `decision-reply`.
- Every structured Message has non-empty authored content, written in the same operation that
  creates its record, so unknown kinds and older clients degrade to the content.
- One Server Message reader projects every typed record. A record owns its mutable lifecycle,
  belongs to exactly one Message, and its events refetch the Message instead of posting receipt
  Messages.
- Haus stores one current representation per kind. Migrations rewrite obsolete shapes; there are
  no per-kind payload versions or legacy readers.
- A new body kind exists only when a distinct authored product act needs one.

## Consequences

Rejected: empty anchor Messages, a generic card or action table, arbitrary JSON content blocks,
provider-specific kinds, and permanent multi-version readers.
