---
summary: Chats contract. The durable conversation container and its four kinds (channel, dm, captain, task), who creates and labels them, the implicit DM pair, archive and delete, and transcript loading rules.
read_when:
  - changing chat kinds, chat lifecycle, archive or delete, or chat identity and labels
  - changing how a channel relates to its Project
  - changing how a chat transcript loads or reconciles an optimistic draft
---

# Chats

A Chat is the long-lived shared conversation in Haus. It is not a session: sessions come and go
inside it ([sessions](sessions.md)), and a session reset never replaces the Chat.

## Kinds

`chats.kind` is `channel`, `dm`, `captain`, or `task` (`apps/server/src/postgres/schema/chats.ts`).

- A `channel` is either `#all` (`chats.is_all`, one per Server, always named `all`) or a
  [Project](projects.md), whose id is its channel's Chat id. People create one with New project;
  nothing creates a bare channel.
- A `dm` pairs one human membership stint with one Agent.
- A `captain` chat is a Captain's own chat ([tasks](tasks.md)).
- A `task` chat hangs under its Project's channel ([tasks](tasks.md)).

## Identity and creation

- The Server creates, names, orders, archives, and deletes Chats through first-party APIs. Agent
  engines never create, name, archive, or delete a Chat.
- An implicit human and Agent DM selection in the sidebar is not a Chat and has no id. Listing or
  opening it persists nothing. The first durable send resolves the membership stint and Agent,
  creates the pair Chat under its uniqueness constraint, and writes the message atomically.
- Labels are Server-owned presentation. A DM titles by its peer; a channel by its name.

## Archive and delete

Only a Server Owner or Admin manages channel lifecycle (`apps/server/src/chats/channel-lifecycle.ts`),
and only for a Project channel. `#all`, DMs, Captain chats, and Task chats have no independent
archive or delete.

- Archive hides the channel from normal lists without deleting its row. It stays readable by id,
  listable through `chat.listArchived`, and can be unarchived. While archived, it and its Tasks'
  chats accept no writes. Undrained Agent work is canceled and never replayed after restore.
- Delete is irreversible and needs the channel name typed exactly. It removes the Project, its
  Tasks and their chats, durable dependents, and attachment bytes.
- A Project that is any Agent's home cannot be archived or deleted (`PROJECT_HAS_AGENTS`).

## Loading

- Chat routes keep the shell and composer mounted while transcript data loads. Loading shows as the
  shared spinner in screen chrome, never as copy or skeletons in the transcript body.
- Rows carry no entrance motion. Every row paints at full weight in the frame it mounts.
- Optimistic rows are App-local. When a send reconciles, including the first send that
  materializes a DM, rows already visible must not change appearance.
