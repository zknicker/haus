---
summary: The Projects contract. Humans create Projects and each Project is its channel; `#all` stays the everyone channel and is not a Project. A Project carries one key, which prefixes its Issue codes under ADR 0062 (its Tasks take none), its home Agents (Captains), its `AGENTS.md`, its Issue board, and the default Machine for its Tasks; it has no repos, which belong to the Server (ADR 0060). Every Agent has exactly one Project. Covers the data shape, settings and who edits them, `#all`, Agent placement, and the one-time migration from channels.
read_when:
  - creating, configuring, archiving, or listing Projects or their channels
  - changing a Project's key, its Agents, its `AGENTS.md`, or its default Machine for Tasks
  - changing which Project an Issue or a Task belongs to, or how a Project's key numbers its Issues
  - deciding whether a Project should list repos (it does not: ADR 0060)
  - changing an Agent's Project
  - changing what an Agent may read, post in, or start Tasks in across Projects
  - writing or running the channels-to-Projects migration
---

# Projects

[ADR 0055](../docs/adr/0055-projects-own-agents-and-tasks.md) is the product contract. A
**Project** is the home of an effort: one channel, the Tasks filed in it, the Agents that own it,
and the settings its work runs with. Tasks are [tasks.md](tasks.md). What reaches an Agent is
[inbox.md](inbox.md#hearing). Drive areas are [artifact-drive.md](artifact-drive.md#areas).

[ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) amends this spec:
a Project owns its [Issues](issues.md), which take its key (step 2); its Tasks are agent sessions
that take no number; its home Captains stop hearing its Tasks ambiently (step 3); and the default
place for Workers became the [default Machine](#default-machine) for its Tasks (step 7). Where a
section below says Task key or Task numbers, read Issue codes from step 2.

## A Project is its channel

- Every channel is a Project, and every Project is one channel. There is no channel without a
  Project and no Project without a channel. DMs and Task Chats are not Projects.
- A Project's id is its channel's Chat id. The `projects` row is keyed by `chat_id` and holds what a
  bare channel lacks, so a Project never has a second identity:

  | Field | Shape |
  | --- | --- |
  | `chat_id` | The channel's Chat id, primary key, references `chats` |
  | `server_id` | The Server |
  | `task_key_id` | The Project's key, a `task_keys` row, unique across Projects |
  | `default_task_computer_id` | The [default Machine](#default-machine) for its Tasks, or null |

  The everyone channel `#all` is the chat whose `chats.is_all` is true, exactly one per Server and
  always named `all`. It has no `projects` row: `projects.chat_is_all` joins the composite
  `projects_chat_fk` to `chats.is_all` and `projects_chat_not_all` requires it false, so Postgres
  refuses a Project on `#all` (migration `0142_all-is-a-chat`, ADR 0059 decision 5). The default
  place landed with W3 (migration 0144). A check keeps the Computer id set exactly when the place
  is `computer`, and the API renders it as `computer:<computerId>`.
  A Project has no repos ([Repos](#repos)). Home Agents are `agents.home_project_id`
  ([Agents](#agents)). Name, description, icon, color, archive, and delete stay on the channel's
  Chat row as they are today ([chats.md](chats.md#channels-are-projects)).
- The wire noun is `project`. `packages/haus-api/src/project.ts` holds `projectSchema` (the fields
  above plus the channel's `chatId`, `name`, and the home Agent ids) and the create and update
  inputs. The tRPC feature is `apps/server/src/haus-api/project/`. `chat.createChannel` and
  `chat.updateChannel` are deleted in the same wave, and `taskKey.create` with them.
- The Project's channel keeps Chat kind `channel`. Agents and people still address it as
  `#name` in targets, mentions, and links.

## Creating a Project

- Only people create Projects. "New project" suggests an editable Issue key from the name and
  previews the next Issue code. The Server creates the channel and its `projects` row and claims
  the key's ledger entry in one transaction. The key is optional
  on `project.create`. There is no repo step
  ([ADR 0060](../docs/adr/0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md)
  decision 1). Asking for a purpose, the channel description, at creation is not built yet. The creator becomes the channel's first human member. There is no "New channel".
- Agents cannot create Projects. `POST /api/agent/channels/create` and `haus channel create` are
  deleted. An Agent asked for a new Project says that a person creates it in the App.
- A new Project has no Agents. A person adds them in its settings.
- After the create commits, Haus writes the Project's `projects/<key>/AGENTS.md`, a
  `# <name> rules` heading, unless a file is already there
  ([artifact-drive.md](artifact-drive.md#areas)). Settings → Projects → the Project → Rules links
  it.

## Settings

Settings live on the Project's page in the App, Settings → Projects → the Project
(`settings/projects/:projectId`, the id being the channel's Chat id). The Projects list shows every
open Project with its key, home Agents, and default Machine, and its archived Projects with
Restore. Every Project menu (sidebar row, tab, header) has one **Project settings** item that
opens the page; `#all`, which has no page, keeps its own name, description, icon, and color
dialogs. There is no Overview pane.

| Setting | Owner | Lands in |
| --- | --- | --- |
| Name, description, icon, color | The channel, as today | J2 |
| Key | `projects.task_key_id` | J2 |
| Agents | `agents.home_project_id` | J3 |
| `AGENTS.md` | A link that opens `projects/<key>/AGENTS.md` in Drive | J2 |
| Default Machine | `projects.default_task_computer_id` | ADR 0062 step 7 |
| Connections | `project_mcp_connection_grants` ([mcp.md](mcp.md#agent-access)) | ADR 0062 amendment, 2026-11-29 |

- Any person who can open the Project edits its settings, as channel editing works today. Agents
  never edit Project settings.
- Every settings change publishes `project.updated` with the Project's id. The App's Project query
  owns the state.

### Key

- A Project has exactly one key, which prefixes its [Issue codes](issues.md#codes).
  No two Projects share a key.
- The key is editable until the first Task or Issue is numbered under it. From then on it is
  fixed, because codes, bare-code references, and commit trailers carry it. Changing it moves the Project's Drive
  folder to `projects/<new key>/` in the same transaction.
- A key matches `^[A-Z][A-Z0-9]{1,4}$` and is unique on the Server. A requested key owned by
  another Project is `TASK_KEY_TAKEN`. Renaming requires a key absent from the ledger.

### Allocating a key

The App and Server use `availableProjectKey` in `packages/haus-api/src/project-key.ts`.

1. Take the uppercase of every letter and digit in the name, in order. A name with none becomes
   `P` plus the next free number (`P2`, `P3`, ...), and the rule stops.
2. With fewer than 2 characters, pad with `X`. With more than 4, keep the first 4.
3. If the result collides with a key owned by a Project, append `2`, then `3`, and so
   on, trimming the base from the end so the key stays within 5 characters.

The result always matches `^[A-Z][A-Z0-9]{1,4}$` once the base starts with a letter. A base that
starts with a digit is prefixed with `P` before step 2.

Archived Projects keep their keys. Once deletion removes the Project row, creation can reclaim
its key automatically or by explicit choice. The ledger keeps its counter. After `TECH-60`,
the next Project using `TECH` starts at `TECH-61` and its key is already fixed. The previous
[Drive folder](artifact-drive.md) is archived separately so the new Project starts with fresh rules.

### Agents

- An Agent's Project is `agents.home_project_id`. Every active Agent has exactly one, an open
  Project that is never `#all`; only a retired Agent may have none (`agents_home_project_shape`).
- The Project's Agents are the Agents whose home it is. Adding an Agent in a Project's settings
  moves its home there from wherever it was. The settings list shows where each candidate lives
  now, so a person sees what the move takes away.
- Agent creation takes a Project, an open Project validated in the creating transaction;
  `#all` is never one. `agent.create` requires `homeProjectId`, and the App's create dialog asks
  for one and, with no Project, says to create one first. `haus agent create --project <key>`
  names it; without the flag the new Agent joins the creating Agent's own Project, refused when
  that Project is not open.
- Moving an Agent changes what reaches it ([inbox.md](inbox.md#hearing)) and which Project
  `AGENTS.md` its main session receives ([ADR 0054](../docs/adr/0054-drive-holds-what-agents-know-and-follow.md)
  decision 7). It does not touch its session, its memory, or its machine
  ([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md)). Queued
  inbox items stay queued.
- An Agent cannot move itself. A person moves it from either the Project's settings or the
  Agent's own settings.
- Moving or creating an Agent starts its read position at the present in its new home's channel
  and Tasks, so the history it never heard is not unread.

### Repos

A Project has no repos
([ADR 0060](../docs/adr/0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md)).
`project_repos` and `project_repo_links` retired in migration `0152_repos-belong-to-the-server`.

- A repo is a Server-level `repos` row, a lower-cased GitHub `owner/name`. Any Agent in any
  Project may use any repo. A repo joins the list only after a Computer's repo folder is added.
- Each Computer lists where its repos live as `repo_folders`, added by its attacher from the
  Device page or `haus-computer repo add`. [tasks.md](tasks.md) owns how Tasks work in them,
  and [docs/api/projects.md](../docs/api/projects.md#repos-and-repo-folders) the API.

### Default Machine

ADR 0062 step 7 replaced the default place for Workers with it: migration `0165_delete-workers`
renamed `default_worker_computer_id` to `default_task_computer_id` and cleared cloud defaults.

- `default_task_computer_id` is the Computer a Task started in this Project runs on when its
  starter names none ([tasks.md](tasks.md#machine-and-model)). Null means the starter picks one,
  and the Home composer and `haus task start` say so.
- A crew Task uses its Captain's crew Machine (`agents.crew_computer_id`, set in the Captain's
  settings) first, then this default ([tasks.md](tasks.md#captains-and-the-captain-chat)).
- Removing the Computer clears every Project default that names it in the same transaction.
- `project.setDefaultMachine { serverId, projectId, computerId | null }` sets it from Settings →
  Projects → the Project, publishing `project.updated`. There is no cloud value.

### Connections

A Project's connections are the MCP connections its Captains and every Task in it can call.
Unlike the other settings, only an Owner or Admin changes them (`project.setConnection`), from the
Project's **Connections** section or a connection's **Project access**; a Member sees the switches
disabled. The contract is [mcp.md](mcp.md#agent-access).

## The Haus project

- `#all` is not the Haus project ([ADR 0059](../docs/adr/0059-haus-starts-empty-without-cove.md),
  amended 2026-11-20). A new Server creates `#all` and no Project. Migration `0142_all-is-a-chat`
  moves an existing Server's Haus project to a new `#general` (see [Migration](#migration-from-channels)).
- Every member of the Server belongs to the Haus project's channel, as they belong to `#all` today.
- Its rules are `haus/AGENTS.md`. It has no `projects/<key>/` folder, and its Drive area is `haus`.
- It cannot be archived or deleted, and its channel cannot be renamed (`PROJECT_NAME_FIXED`).
- Its key is the key `#all` used, which is `GEN` on every Server that never configured another.

## Generalists

Retired 2026-11-20 by Zach's decision that every Captain belongs to a real Project. `#all` is no
Project and no Agent's Project, so creation and `agent.setHome` refuse it, and every active Agent
hears it as the team room ([inbox.md](inbox.md#hearing)). No Agent hears a Project that has no
Agent of its own, and every Agent is refused `TASK_PROJECT_NOT_HOME` outside its Project.

## What an Agent may do outside its home

[ADR 0067](../docs/adr/0067-captains-stay-in-their-project-and-cross-lanes-by-issue.md): a
Project's channel and Tasks belong to its home Captains. People keep reading and posting
everywhere; this narrows Agents only.

- A Captain hears, is @mentioned in, posts in, and follows reply chains and Tasks only in its home
  Project, its own Captain chat, and `#all` ([inbox.md](inbox.md#hearing)). `readChatLane` in
  `apps/server/src/chats/chat-lane.ts` names a channel's or Task's Captains: the Project's home
  Captains, or every active Captain in `#all`.
- Every Agent still reads every Project's channel, Tasks, and Issues on its Server for context
  (`haus message read`, `history`, `search`, `task show`).
- An Agent's post into another Project's channel or Tasks is refused with `POST_OUTSIDE_PROJECT`
  (403), whose next action is to file an Issue on that Project's board. This covers
  `haus message send`, `haus task start --target` from another Project's
  message, `haus decision`, claim create, claim, and assign, following a reply chain there,
  `haus task archive`, `unarchive`, and `attach-pr`, a reminder anchored on a message or Task
  there, and adding a reaction there (removing an old one stays allowed). `haus task send` is
  narrower still: only a Task's own Captain sends to it (`TASK_SEND_NOT_CAPTAIN`, [tasks.md](tasks.md)).
  A Captain's own crew Tasks (`tasks.captain_id`) are never refused, so a Captain moved to another
  Project still messages, archives, reminds on, and attaches to the crew it left behind.
  An archived Project refuses with `TARGET_READ_ONLY` first.
- In a Project's channel and its Tasks the @ picker lists only that Project's home Captains and
  the people; `#all` lists every active Captain. A message, from a person or an Agent, that
  @mentions a Captain homed in another Project is refused with `MENTION_OUTSIDE_PROJECT`, naming
  the Captain and its Project; nothing is written. The App shows the message under the composer
  and keeps the draft. A Captain chat is unchanged: an @mention there renders and wakes nothing.
- A claim in a channel or Task goes only to one of that place's Captains, from a person or an
  Agent, and the App's assignee list offers only them; a claim in a Captain chat goes only to its
  Captain. A reminder anchor is out of an Agent's reach in another Project's channel or Tasks, a
  deleted Chat, or another Agent's Captain chat.
- Moving a Captain to another Project moves where it may post and be mentioned, from the next
  message.
- A person starts a Task in any accessible Project. A Captain starts crew only in its home
  Project, including from a DM or `#all`. Another Project is refused with `TASK_PROJECT_NOT_HOME`.
  A Task can start a child only in its own Project, anchored in its own chat ([tasks.md](tasks.md)).
- A Captain hands work to another Project by filing an Issue on that Project's board, never by an
  @mention in its channel ([issues.md](issues.md#cli-and-agent-routes), ADR 0067 decision 4).
- Agent channel membership is deleted: the `channel_agent_participants` table, its single write
  seam `joinChannelAgents`, and `haus channel join`, `leave`, and `add`. Channel mutes are deleted
  with them ([inbox.md](inbox.md#hearing)). `haus channel info` and `haus channel members` stay and
  report the Project's key and home Agents.

## Archiving and deleting

- A Project with home Agents cannot be archived or deleted. The Server refuses with
  `PROJECT_HAS_AGENTS` and names them. A person moves them first. Retired Agents do not count;
  deleting the Project moves any retired Agent homed there to the Haus project.
- Otherwise archiving and deleting a Project are the channel's archive and delete
  ([chats.md](chats.md#config-and-observation)). Under ADR 0062, archiving a Project archives its
  active Tasks, and their unarchive is refused while the Project stays archived. Deleting a
  Project deletes its Tasks with the channel and its `projects` row, and also its Issues and its
  Tasks' hidden `task` agent rows; active Tasks are archived first, so their sessions and
  worktrees are cleaned up. It deletes no repos, because repos belong to the Server. Its
  key's ledger entry stays, so its numbers are
  never reused. Cloud work attached to those Tasks stays and loses its Task.

## Migration from channels

One migration in J2 turns channels into Projects. J3 sets each Agent's Project. Both are idempotent: a
second run changes nothing.

1. **Projects (J2).** Each live or archived channel gets a `projects` row. The `#all` channel is
   the Haus project and is renamed `haus`, after any existing `haus` channel is renamed `haus-2`
   or the next free suffix. The migration logs that rename.
2. **Keys (J2).** Each Project takes its channel's ledger entry. Where several channels share one,
   the Haus project keeps it if it is among them. Otherwise the channel with the most Tasks under
   it keeps it, and the oldest channel wins a tie. Every other channel gets a new entry whose key
   follows the [key rule](#allocating-a-key). Existing Task identifiers never change
   ([tasks.md](tasks.md#keys)).
3. **Task Projects (J2).** Each Task's Project is its origin Message's channel. A Task from before
   Tasks were places, with no origin, takes the Project that holds its key. When no channel holds
   that key, the Task goes to the Haus project. Either way it keeps its key and number.
4. **Agent Projects.** Migration 0142 (`all-is-a-chat`) moves `#all`'s old Project row to an
   ordinary `#general` and gives each active Agent the open Project where it wrote the most,
   falling back to `#general`.
5. **Memberships (J3).** Migration 0146 (`agents-hear-their-home`) keeps those Projects, marks
   each Agent's Project read at the present so its backlog is not unread, and drops
   `channel_agent_participants` and `agent_channel_mutes`. Queued inbox items stay and drain
   under the rules they were planned with. It logs one line per Agent with the channels it had
   joined and the Project it now hears.

Migration `0142_all-is-a-chat` (E2d, ADR 0059 amended 2026-11-20) then takes `#all` out of
Projects, idempotently, with a `RAISE NOTICE` per decision:

1. On each Server whose `#all` has a `projects` row, a new channel `#general` (the first free of
   `general`, `general-2`, …) takes that row, its key and counters, every Task's `project_id`, and
   every Task chat's parent. The human members of `#all` join it. Tasks keep their ids and numbers;
   origin Messages stay in `#all`.
2. Each active Agent homed in `#all` moves to the unarchived, undeleted Project it authored the most
   messages in over the last 30 days, then all time, then the oldest Project, counting a Task's
   messages toward its Project. `#onboarding-owner` is chosen only when nothing else qualifies, and
   `#general` when nothing does. A retired Agent homed there gets a null home, which
   `agents_home_project_shape` allows only for a retired Agent.
3. Every other channel named `all`, archived and deleted ones included, becomes `all-2` or the
   next free suffix, and every `is_all` chat is renamed `all`; `chats_shape` requires that name.
