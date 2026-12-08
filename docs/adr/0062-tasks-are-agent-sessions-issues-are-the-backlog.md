---
summary: A Task is one fresh agent session with its own chat, and an Issue is the Project-keyed backlog card.
read_when:
  - changing what a Task is, how it starts, or its archive
  - changing Issues, their states, assignee, or codes
  - changing the Captain chat, crew briefs, or Task messaging
status: accepted
---

# ADR 0062: Tasks Are Agent Sessions, Issues Are the Backlog

## Context

A Haus Task was three things at once: a place, a backlog card, and the anchor for Workers, the
parallel runs a Captain started on a Computer or in a vendor cloud. Nobody could talk to a Worker
directly. Capy separates these: a thread is one agent session you talk to, an issue is the card,
and a Captain is a long-lived thread with a crew. The Server runner already keyed every session by
agent id ([ADR 0057](0057-agents-run-on-the-server-and-machines-run-their-tools.md)), so the
engine for a Task agent existed.

## Decision

1. **A Task is one agent session with its own chat,** started by a person (from Home or a
   Project) or by a Captain as crew, on one Machine, with any supported model. You talk to it
   directly. Tasks never start Tasks.
2. **A Task has no backlog fields.** It is active or archived (`tasks.archived_at`). Its activity
   is `working`, `waiting`, `idle`, or `failed`. Its title comes from its first message and is
   renamable. Its short id (8 lowercase Crockford base32 characters, unique per Server) names it in
   the CLI, URLs (`/tasks/<shortId>`), branches, and commit trailers.
3. **A Task is a hidden agent** of kind `task`, so the runner session, inbox, invocation ledger,
   and worktrees key on its agent id. Task agents never appear in people lists, rosters,
   greetings, or hearing candidates. Its credentials reach its own chat, its Project's Issues, and
   Drive through the Server; it has no `drive/` folder.
4. **A Captain stays its own kind** on the same base, with memory, a home Project, its crew,
   recurring reminders, claims, and one session across every chat. It never archives and is never
   promoted from a Task. Its crew Machine and crew model are its own settings, falling back to the
   Project default.
5. **One shared Captain chat per Captain,** visible to everyone on the Server. It reaches its own
   Captain and no other agent. Each person has `member` and `subscribed` flags on it. Every
   Captain has an active human owner. Agents have no DMs; person-to-person DMs are unchanged.
6. **An Issue is the backlog card.** It belongs to one Project and carries its code (GEN-12),
   never reused. States are fixed: Backlog, Todo, In progress, Done, Canceled. It has a priority,
   one assignee (a person, a Captain, or a Task), a due date, labels, a parent, comments, and an
   activity timeline, and links the Tasks and pull requests working on it. Only an explicit edit
   changes its state. Any Captain or Task may create Issues in its own Project.
7. **The woken agent is derived from the assignee.** An active Task assignee wakes that Task; a
   Captain assignee wakes the Captain. The actor never wakes itself, and Backlog wakes nobody.
   Archiving a Task hands its open Issues back to its Captain, else to its starter. A bare `GEN-12`
   in text is a passive link.
8. **Claiming an Issue is compare-and-swap** on the assignee (`--expect-assignee`), failing with
   `ISSUE_TAKEN`. `haus task start --issue` checks, creates, links, assigns, and queues in one
   transaction, idempotent by request id. This is distinct from a message claim
   ([ADR 0051](0051-claims-are-the-lock.md)).
9. **A Captain works from Issues.** Its queue is `issue_assignment` inbox items. It does not hear
   every Task chat in its Project. Each settled turn of a crew Task sends the Captain one
   content-free `crew_finish` item (finished, failed, or waiting).
10. **Messages reach a Task three ways.** `steer` (the default) lands at the next tool boundary,
    `interrupt` aborts and reruns with the message first, and `queue` waits for the next turn.
    `haus task send` is the one way an agent messages a Task. A message to an archived Task
    unarchives and wakes it.
11. **A Task works only on its own Machine,** which its Device access must allow
    ([ADR 0057](0057-agents-run-on-the-server-and-machines-run-their-tools.md)). Any other target
    is refused `task-machine-only`. A Task whose Machine is offline parks without holding a runner
    slot.
12. **Archive frees, it does not retire.** It ends the process, deletes the session, kills
    background processes, releases the desktop lease, and removes clean worktrees. Unpushed
    worktrees stay. Unarchive starts a fresh session from a bounded slice of the chat.
13. **Shared capacity.** The runner caps live Claude processes and admits Captain and
    person-driven turns before crew turns, with aging. Idle Task sessions park. Each Device caps
    running invocations. The first desktop call takes a machine-wide lease for its session.
14. **Workers and the cloud hand-off are deleted.** `WORKER.md` survives as a Captain's crew rules.
15. **No migration or compatibility code.** Breaking changes and protocol bumps are fine.
    Production data is fixed by one-off scripts run outside product code.

## Consequences

- Capy is the reference for nouns, fields, states, and verbs. Haus diverges where it has a reason:
  Tasks carry no code, each Project's key prefixes its Issues, Issue states are fixed, an Issue
  has one assignee, the woken agent is derived rather than stored, there is no Issue visibility or
  relations beyond sub-issues, and delivery defaults to `steer` rather than `interrupt`.
- [Tasks](../../specs/tasks.md) and [Issues](../../specs/issues.md) are the contracts.
