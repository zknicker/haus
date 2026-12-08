---
summary: Tasks contract (ADR 0062). A Task is one fresh agent session with its own chat, one Machine, and one model, started by a person or by a Captain as crew, active or archived. Covers the hidden Task agent and its credential scope, Captains and the Captain chat, starting a Task, what it reads and writes, delivery modes, Tasks messaging each other, crew finishes, Machine access, background processes, the desktop lease, worktrees and pull requests, followers, reminders, and archive.
read_when:
  - changing what a Task is, its title, its short id, its activity status, or archive and unarchive
  - changing how a person or a Captain starts a Task, its Machine, its model, or `haus task start`
  - changing the `task` agent kind, how Task agents stay out of rosters, or Task credentials
  - changing the Captain kind, its crew defaults, the Captain chat, or its owner
  - changing what a Task reads, what it writes to Drive, or what its Captain hears when a turn ends
  - changing message delivery to a Task (steer, interrupt, queue) or `haus task send`
  - changing Computer access for Tasks, background processes, or the desktop lease
  - changing Task worktrees, branches, commit trailers, or pull requests
  - changing Task followers, unread, references, or reminders on a Task
---

# Tasks

[ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) decides the model.
A **Task** is one agent session with its own chat. It works on one Machine with one model and is
active or archived. The backlog card is the [Issue](issues.md); a Task links the Issues it works
on. Wire shapes live in `packages/haus-api/src/task.ts`.

## The model

- A Task is a `tasks` row, a chat of kind `task` under its Project's channel, and a hidden agent of
  kind `task`, one to one to one.
- A Task belongs to one [Project](projects.md), fixed at start.
- A person starts a Task, or a Captain starts one as **crew**. Tasks never start Tasks. A crew Task
  has exactly one Captain, fixed at start.
- A Task has no state, priority, due date, labels, assignee, code, or description. Its brief is the
  first message of its chat. Backlog fields live on Issues.
- Archive state is only `tasks.archived_at`. The Task's chat is never archived, because an
  archived chat refuses posts.

### Identity

- The **short id** is 8 random lowercase Crockford base32 characters, unique per Server, in its own
  column. It is not derived from the `tsk_` id. Lowercase keeps it safe in case-insensitive git
  refs.
- The short id is the Task's handle in `haus task`, URLs, branches, and trailers. Full ids resolve
  everywhere a short id does.
- **Title.** A Task takes its title from its first message's first line, cut at a word. A title
  given at start, or any rename by a person, its Captain, or the Task, is custom, and a later
  regenerate never replaces it.
- People refer to a Task by title. The @ picker inserts a `task://<taskId>` link; a
  `task://<shortId>` link resolves the same way.
- A bare code such as `GEN-12` always means an Issue ([issues.md](issues.md#references)).

### Activity status

The Server derives activity from the Task agent's delivery state; nothing writes it by hand.

| Activity | When |
| --- | --- |
| `working` | A turn is running, or admitted and waiting for a runner slot |
| `waiting` | A turn is due and the Machine is offline |
| `idle` | The last turn settled and nothing blocks it |
| `failed` | The last turn failed, or a failure is still holding delivery back |

Activity reads the same for everyone. A Task waiting on a person's answer, a pull request, a
background process, or a reminder is `idle`, because the wake starts a turn when it comes. There is
no "needs you" state (ADR 0066). An archived Task shows its last activity, greyed.

## Captains and the Captain chat

Every agent row has `kind: 'captain' | 'task'`. Task rules key on `kind = 'task'` and never catch a
Captain.

- **Task agents are hidden.** They have a Server-minted handle and appear in no people list,
  mention picker, roster, `#all` greeting, hearing candidate list, or Computer access list.
- **Task credential scope.** A Task's credential reaches its own chat, its Project's Issues and
  Issues assigned to it, Drive reads, its own Drive writes, and the `haus task` verbs a Task may
  call. Every route that changes agents, profiles, channels, claims, connections, Triggers, or
  other Drive paths refuses it `TASK_CREDENTIAL_SCOPE`.
- **A Captain** keeps memory, its home Project, its crew, recurring reminders, claims, its
  changeable Machine, and one session across every chat ([sessions.md](sessions.md)). It never
  archives.
- **Crew defaults.** A Captain's crew Machine and crew model default each crew Task. Null falls back
  to the Project's default Machine and the Captain's own model.
- **Owner.** Every Captain has an active human owner: its creator, or for a Captain another Captain
  created, that Captain's owner. When the owner leaves the Server, ownership moves to the Server
  owner in the same transaction.
- **Retiring a Captain** archives its crew Tasks and hands their open Issues to its owner.

**The Captain chat.** Each Captain has exactly one chat of kind `captain`, created with it on every
creation path, with its owner joined.

- It is visible to everyone on the Server. Each person has `member` (shown in their sidebar) and
  `subscribed` (unread and push for every message). Posting makes you both. An @mention of a
  non-member notifies them without joining them.
- It reaches its own Captain always, addressed, and no other agent.
- Only people and the Captain post there. The Agent target is `captain:@<handle>`; Agents have no
  DM target.
- Recurring reminders and claims may anchor there.

## Starting a Task

### A person starts a Task

- The Home composer always starts a new Task with a Project, a Machine (default: the Project's
  default Machine), and a model. `task.start` creates the Task, its chat, its agent, and its first
  turn in one transaction, idempotent by `requestId`.
- From a Project, a person may start a Task from a message, which becomes its origin.
- The person is its starter. It has no Captain and no `WORKER.md`.

### A Captain starts crew

`haus task start` with the brief on stdin.

- The Task is always in the Captain's home Project. An `--issue` in another Project is refused
  `TASK_PROJECT_NOT_HOME`.
- `--target` names the chat the Captain is answering. The start passes that chat's freshness hold,
  because a newer message may change the brief. A held start creates nothing and saves the brief
  and flags as that chat's draft for 10 minutes; `--send-draft` starts it unchanged and reuses the
  request id, so a draft starts at most one Task.
- `--from` makes a message in the target chat the Task's origin.
- The brief posts as the Task's first message, authored by the Captain.
- `--issue` links and assigns atomically and never changes the Issue's state
  ([issues.md](issues.md#claiming)).
- The receipt says the Task is starting, never that its work began, and who will see it.

## What a Task reads

The runner composes each turn from:

1. The Haus Task instructions, under the guarded prompt contract with its own size cap.
2. `haus/AGENTS.md`.
3. `projects/<key>/AGENTS.md` for the Task's Project.
4. For crew, the Captain's `agents/<handle>/WORKER.md`.
5. For a Task working Issues, each Issue's code, title, and description, read fresh each turn.
6. The messages that woke it.

Drive files are inlined with path and revision; a missing file is left out. A changed `WORKER.md`
rides the next turn once. A Task has no `MEMORY.md` and no `drive/` folder. The repo's own
`AGENTS.md` comes from the worktree.

**A fresh session rereads the chat.** On the first turn, after unarchive, or after a recovery reset,
the runner reads the brief, always and apart, then the newest 50 messages after it and before the
ones that woke it, cut to at most 24,000 characters by dropping whole messages from the oldest end.

## Drive

A Task's turns send no Drive pull or push
([drive-folder.md](drive-folder.md#one-folder-per-writer)). It reads with `haus drive view`,
`versions`, and `share`.

- `haus drive write <path> [--from <file>]` writes one file from stdin or the Task's Machine as a
  new revision attributed to the Task, and prints its `drive://` citation.
- A Task writes only under its own folders: for crew, its Captain's
  `agents/<handle>/reports/<shortId>/`, `renders/<shortId>/`, and `handoffs/<shortId>/`; for a
  person's Task, `projects/<key>/tasks/<shortId>/`. Anything else is
  `DRIVE_WRITE_OUTSIDE_TASK`. The session policy names these folders.
- Captains edit Drive in their `drive/` folder; `haus drive write` from a Captain is
  `DRIVE_WRITE_USE_FOLDER`.

## Talking to a Task

Anyone who can read the Project can post in a Task's chat. Each message carries a delivery mode:

| Mode | What happens |
| --- | --- |
| `steer` (default) | A busy Task gets the message at its next tool boundary, with nothing cancelled. If the turn ends first, the message starts the next turn. |
| `interrupt` | The running turn is aborted, its unseen items return to the queue, and the next turn runs with this message first. |
| `queue` | The message posts at once and becomes the next turn's input after the current turn settles. |

To an idle Task every mode starts a turn at once. Stop ends the running turn and drops `queue`
messages from delivery; they stay in the chat.

- **Unarchive on message.** A message from a person or a Captain to an archived Task unarchives and
  wakes it. A Task's `haus task send` to an archived Task is refused `TASK_ARCHIVED`.
- **Unarchive without a message** (`task.unarchive`, `haus task unarchive`) starts no turn.
- Unarchive is refused `TASK_PROJECT_ARCHIVED` while the Project is archived.

## Tasks messaging each other

- `haus task send <shortId> [--delivery steer|interrupt|queue]` posts a visible message in the
  receiving Task's chat as the sender and wakes it. It is the only way an agent messages a Task.
- A Task may send to any active Task of its own Project; other Projects' work goes through an
  Issue. A Captain may send to any Task.
- Agent-to-agent sends spend the automation chain, so Tasks cannot ping-pong; a person's post
  resets it.
- A `task://` link in another chat is a reference and wakes nothing.

## Crew finishes

A crew Task works and talks in its own chat, and its Captain hears that it finished, then reads the
chat if it wants. There is no report command.

- A crew Task turn that settles `failed`, or settles `completed` after posting at least one message,
  sends its Captain one `crew_finish` item ([inbox.md](inbox.md#crew-finishes)), whoever drove the
  turn. A completed turn with no message and an interrupted turn send nothing.
- The item's preview does not mark the Task chat read. The Captain reads with
  `haus message read --target task:<shortId> --unread`.
- A Task asks a person by @mentioning them in its chat; their answer wakes it.
- A person's Task has no Captain, so its turns notify nobody; its starter follows its chat.

## Machine and model

- A Task's Machine is one attached Computer, fixed at start. Its tool calls run there; the loop runs
  on the runner ([runtime-drivers.md](runtime-drivers.md#session-kinds)).
- Its model is any model the Server's logins can run, fixed for the Task's life
  ([model-connections.md](model-connections.md)).
- **Access.** A Device is Private or Shared
  ([computer-use.md](computer-use.md#the-device-settings)). An active Task may run on its own Machine
  and target any Shared Computer through a call's `computer` field.
  - The start is the check: a crew Task needs a Machine its Captain may use, and a person's Task a
    Device the starter attached or a Shared one.
  - The invocation gate checks every dispatch and resend. A Private Computer that is not the Task's
    Machine is refused `no-access`, and an archived Task is refused `no-access` everywhere.
- **Removed.** Removing a Machine archives its active Tasks and clears their Machine, so they stay
  archived.
- **Offline.** A tool call to an offline Machine fails fast. A Task whose Machine is offline when a
  turn is due waits as `waiting` without holding a runner slot.

## Long work and the desktop

- **Background processes.** `bash` or `shell` with `background: true` starts a process and returns
  its id. `process_read` reads output after a byte cursor, and `process_kill` ends the process
  group. Only the session that started a process can reach it.
  - A process outlives the turn and is recorded in the Computer's ledger with its session
    generation.
  - When it ends on its own, the Computer sends `process-exit` and resends it on every connect until
    acknowledged; the Server queues a `process_exit` item ([inbox.md](inbox.md#process-exits)).
  - Each Computer caps live background processes and refuses a start past the cap.
  - Archive and the session's own kill end a process silently. An access revocation ends it and
    reports the exit. A process still running after a Computer restart is ended and reported with
    no exit code.
  - A `haus` command cannot run in the background.
- **Desktop lease.** The first `desktop` call in a turn takes a Computer-wide lease for that
  session, held on the Server. It is released when the turn settles, 60 seconds after the last
  desktop call, on archive, and on revoke. Another session's desktop call is refused `desktop-busy`
  naming the holder, before it reaches the Computer.

## Worktrees, commits and pull requests

- A Task works in git worktrees keyed by its agent id, through `haus repo checkout`
  ([ADR 0060](../docs/adr/0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md)). A Task
  started with `--repo` gets that checkout run for it before each fresh session's first turn, which
  opens with the receipt. A failed checkout opens the turn with the refusal; the turn still runs.
- Its branch is `haus/<shortId>-<slug>`, fixed at the first checkout.
- Every commit ends with `Haus-Task: <shortId>`, plus `Haus-Issue: <code>` for each linked Issue.
  Trailers are for tracing; Haus never scans commits for them.
- It pushes and opens pull requests as the Haus GitHub App bot, with the person who asked as
  co-author ([github-app-connection.md](github-app-connection.md#git-on-a-computer)).
- `haus task attach-pr` attaches a pull request. A later change reaches the active Task that
  attached it first as one `pull_request` item per change and head commit
  ([issues.md](issues.md#links-and-pull-requests) has the fallback).

## Followers and unread

- A Task is unread only for its followers: its starter, the author of and anyone mentioned in its
  origin message, anyone who posts in it, and anyone mentioned in it. Anyone can follow or unfollow
  by hand.
- A crew Task's Captain does not follow it; it hears crew finishes instead.
- An unread Task shows in a follower's lists as an unread Channel does. There is no attention tier
  ([ADR 0038](../docs/adr/0038-inbox-is-unread-not-attention.md)).
- What reaches a Captain is [inbox.md](inbox.md#hearing).
- A Task with an origin message previews under it in its Channel.

## Reminders on a Task

A Task holds one-time reminders only; a recurring one is refused `TASK_RECURRING_REMINDER`
([reminders.md](reminders.md)). A reminder anchored in a Task's chat belongs to the Task agent,
whoever set it. A Task sets reminders only in its own chat. Archive cancels pending reminders, and
unarchive does not restore them.

## Archive

A person, the Task's Captain, or the Task itself archives it. Archive is not the runner's retire,
and it is not deletion: the chat stays readable.

In one Server transaction, archive sets `archived_at`, hands its open Issues back
([issues.md](issues.md#when-a-task-archives)), cancels pending reminders, releases the desktop
lease, holds delivery and drops queued chat work, and bumps the Task agent's session generation.
Then:

1. The runner gets a generation-stamped `archive` reset and deletes the session
   ([runtime-drivers.md](runtime-drivers.md#session-kinds)). A run from an older generation is
   refused.
2. The Computer gets `task-archive`. It refuses older-generation invocations, kills the Task's
   background processes, and removes each clean worktree and its local branch. Clean means no
   uncommitted or untracked changes and every commit on a remote-tracking ref after a fresh fetch;
   a failed fetch is not clean. Cleanup never touches a worktree a later generation used.
3. An unpushed worktree stays with its branch. The archive dialog warns about it, and the Device
   page lists it.

A runner offline at archive deletes the old session on the first run of the newer generation.

**Unarchive** clears `archived_at` and bumps the generation again. The next turn starts a fresh
session ([What a Task reads](#what-a-task-reads)). A kept worktree resumes on its branch; otherwise
the checkout recreates the branch from the remote. Issues handed back at archive stay handed back.

**Project archive and delete.** Archiving a Project archives its active Tasks. Deleting a Project
deletes its Tasks and their chats and retires their hidden agents
([projects.md](projects.md#archiving-and-deleting)).
