---
summary: Which store owns which state across Server PostgreSQL, the runner volume, Computers, and App storage, plus the modeling decisions the schema alone does not explain.
read_when:
  - changing database schema, persistence ownership, or durable product records
  - deciding whether state belongs in Server, runner, Computer, or App
  - changing read markers, Agent read positions, or sequence allocation
  - changing automation provenance, Task or Issue records, or per-person Captain state
---

# Data model

The Drizzle schema in `apps/server/src/postgres/schema/` is the record of every table and column.
Migrations live in `apps/server/drizzle/postgres/`. This doc covers ownership and the decisions
behind the shape.

| Store | Owner | Holds |
| --- | --- | --- |
| Server PostgreSQL | Haus Server | All collaboration and authorization state, desired Agent configuration, the Agent inbox and delivery ledger, model logins (encrypted), Drive, turn summaries, and synced execution journals. |
| Runner volume | Agent runner | Each Agent's native session, its local inbox copy, and execution journals until they sync. |
| Computer data root | Haus Computer | Attachment credentials, each Agent's `drive/` folder, the invocation ledger, Computer secrets, and cached provider usage. |
| Browser or device storage | Haus App | Query cache, local preferences, presentation state, and optimistic rows. Never authoritative. |

## Time

Every stored instant is UTC, and each viewer formats it in their own zone. `users.timezone` is the
human's IANA zone. The App fills it from the device only while it is null. Agents read it to
resolve calendar reminders, and a reminder keeps its own zone from when it was scheduled
([ADR 0040](../adr/0040-agents-resolve-human-timezones-explicitly.md)).

## Messages

- `chat_messages.body_kind` is the body discriminator
  ([ADR 0025](../adr/0025-messages-carry-typed-product-bodies.md)). One reader projects the kind and
  its record together, and fails the mapping rather than downgrading a typed body to text.
- Every message is authored by a human or an Agent and readable by every human who can read its
  Chat. There is no system author. Work only an Agent should see is an `agent_inbox` item keyed by
  its own identity, such as a fire or a claim assignment, never a message with a filter over it.
- An Agent's message carries the `session_generation` of the run that sent it.
  `agent_session_rotations` records each rotation. The App derives session marks from both.
- `message_causes` is automation provenance. A fire writes no message, so the Agent's answer
  carries the cause, with a snapshot of what the mark shows. Its automation and fire ids have no
  foreign key, so retention can delete the fire and the mark survives
  ([ADR 0026](../adr/0026-automation-provenance-rides-the-agents-message.md)).
- `mentioned_user_ids` is written on every send path from the same parse that adds mentioned
  humans to Tasks as followers. With the inline parent's author and DM membership, it decides
  notifications ([ADR 0038](../adr/0038-inbox-is-unread-not-attention.md)).

## Read positions

`chat_reads.sequence` is a human's read marker and the only Inbox state. A Chat is unread while it
holds someone else's message above it. There is no Ask table and no Done marker.

`agent_chat_reads` is an Agent's read position per Chat. It is keyed by Agent, not session
generation, so it survives rotation, and it only moves forward. The Agent's own messages count as
read. Exact visibility moves it to the highest sequence below which every other author's message
was shown to the Agent.

Raft only advances past messages older than 3 seconds, because a lower sequence may still be
committing. Haus has no settle window: the sending transaction allocates the sequence with
`update chats set last_message_sequence = last_message_sequence + 1`, so the Chat row lock
serializes allocation through commit, and no reader can see N+1 before N. A message inserted
outside that path, such as a hand-written seed, breaks the next send unless it also advances
`last_message_sequence`.

## Places and work

- A Task is a `tasks` row plus its own `task` Chat, whose parent is its Project's channel
  ([specs/tasks.md](../../specs/tasks.md)). A Task agent belongs to one Task, and
  `tasks.agent_id`, `computer_id`, and `model` are all set or all null.
- `agents.home_project_id` is the only Agent-to-Project fact, and it decides what reaches the Agent
  ([specs/inbox.md](../../specs/inbox.md#hearing)). Agents have no channel membership.
- An Issue takes its number from its Project's `task_keys` entry, the same counter Task numbers
  once used, so no key repeats ([specs/issues.md](../../specs/issues.md)). Its assignee and creator
  are each exactly one of a person, a Captain, or a Task.
- A claim is only the lock on its message. It has an Agent assignee and nothing else. Priority and
  labels live on Issues.
- An Agent created by another Agent records a creation nonce and request hash, so a retry finds the
  same Agent under the Server lock ([ADR 0028](../adr/0028-agents-create-agents-directly.md)).

## Per-person Captain state

`agent_unpins` stores the Captains one person unpinned, so a missing row means pinned and a new
Captain needs no write. `captain_folders` and `captain_folder_agents` store one person's folders,
with a Captain in at most one of them. Which folders are folded is App-local, never stored.

## What the Server never stores

The Server stores no full prompts outside the synced journal, no raw provider failure text, no
Computer workspace contents, and no Trigger secret in plaintext. App cache is never authoritative,
and runner and Computer state never substitute for canonical Chat history.

The application role has table and sequence privileges only. Migration and backup use separate
credentials.
