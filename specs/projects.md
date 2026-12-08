---
summary: Projects contract (ADR 0055, amended by ADR 0062). People create Projects; each Project is its channel. `#all` is the everyone channel and not a Project. A Project carries one key for its Issue codes, its home Captains, its `AGENTS.md`, its default Machine, and its connections. It has no repos (ADR 0060). Every active Agent has exactly one Project.
read_when:
  - creating, configuring, archiving, or listing Projects or their channels
  - changing a Project's key, its Agents, its `AGENTS.md`, its default Machine, or its connections
  - changing which Project an Issue or a Task belongs to
  - deciding whether a Project should list repos (it does not, ADR 0060)
  - changing an Agent's Project, or what an Agent may do across Projects
---

# Projects

[ADR 0055](../docs/adr/0055-projects-own-agents-and-tasks.md) is the product contract and
[ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) amends it. A
Project is the home of an effort: one channel, its [Issues](issues.md) and [Tasks](tasks.md), the
Captains that own it, and the settings its work runs with. What reaches an Agent is
[inbox](inbox.md#hearing).

## A Project is its channel

- Every channel is a Project and every Project is one channel. DMs, Captain chats, and Task chats
  are not Projects.
- A Project's id is its channel's Chat id. The `projects` row is keyed by `chat_id` and holds only
  what a bare channel lacks (key, default Machine). Name, description, icon, color, archive, and
  delete stay on the Chat row.
- `#all` is the chat with `chats.is_all`, exactly one per Server, always named `all`
  (`PROJECT_NAME_FIXED`). Postgres refuses a `projects` row on it (`projects_chat_not_all`). A new
  Server creates `#all` and no Project ([ADR 0059](../docs/adr/0059-haus-starts-empty-without-cove.md)).
- The wire noun is `project` (`packages/haus-api/src/project.ts`); the tRPC feature is
  `apps/server/src/haus-api/project/`. The channel keeps Chat kind `channel` and is addressed as
  `#name`.

## Creating a Project

- Only people create Projects. The Server allocates the key (`suggestProjectKey` in
  `packages/haus-api/src/project-key.ts`) and creates the channel, the `projects` row, and the key's
  ledger entry in one transaction. The creator is the first human member.
- Agents cannot create Projects. An Agent asked for one says a person creates it in the App.
- A new Project has no Agents.
- After the create commits, Haus writes `projects/<key>/AGENTS.md` with a `# <name> rules` heading
  unless a file is already there ([Drive](artifact-drive.md#areas)).

## Settings

Settings live on the Project's page (`settings/projects/:projectId`). Any person who can open the
Project edits them, except connections. Agents never edit Project settings. Every change publishes
`project.updated`.

### Key

- A Project has exactly one key, unique on the Server, matching `^[A-Z][A-Z0-9]{1,4}$`. It prefixes
  the Project's Issue codes ([issues](issues.md#codes)). A taken key is `TASK_KEY_TAKEN`.
- The key is editable until the first Issue is numbered under it, then fixed, because codes,
  references, and commit trailers carry it. Changing it moves `projects/<key>/` in Drive in the same
  transaction.
- The suggested key: uppercase every letter and digit in the name; none gives `P` plus the next
  free number; prefix a leading digit with `P`; pad to 2 with `X`; keep the first 4; on collision
  append `2`, `3`, … trimming the base to stay within 5.

### Agents

- An Agent's Project is `agents.home_project_id`. Every active Agent has exactly one, an open
  Project, never `#all`; only a retired Agent may have none (`agents_home_project_shape`).
- Adding an Agent in a Project's settings moves its home there. The list shows where each
  candidate lives now.
- `agent.create` requires `homeProjectId`. `haus agent create --project <key>` names it; without
  the flag the new Agent joins the creator's Project.
- Moving an Agent changes what reaches it and which Project `AGENTS.md` it receives
  ([ADR 0054](../docs/adr/0054-drive-holds-what-agents-know-and-follow.md) decision 7). It does not
  touch its session, memory, or machine. Queued inbox items stay queued.
- An Agent cannot move itself.
- Moving or creating an Agent starts its read position at the present in its new home.

### Repos

A Project has no repos
([ADR 0060](../docs/adr/0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md)). A repo is
a Server-level `repos` row, a lower-cased GitHub `owner/name`, usable by any Agent in any Project.
It joins the list once a Computer's repo folder is added. [Tasks](tasks.md) owns how Tasks work in
them, and [docs/api/projects.md](../docs/api/projects.md#repos-and-repo-folders) the API.

### Default Machine

- `default_task_computer_id` is the Computer a Task in this Project runs on when its starter names
  none ([tasks](tasks.md#machine-and-model)). Null means the starter picks.
- A crew Task uses its Captain's crew Machine first, then this default.
- Removing the Computer clears every default that names it in the same transaction.
- `project.setDefaultMachine` sets it.

### Connections

A Project's connections are the MCP connections its Captains and Tasks can call. Only an Owner or
Admin changes them (`project.setConnection`). The contract is [mcp](mcp.md#agent-access).

## Generalists

There are none. Every Captain belongs to a real Project. `#all` is no Agent's Project, so creation
and `agent.setHome` refuse it, and every active Agent hears it as the team room
([inbox](inbox.md#hearing)).

## What an Agent may do outside its home

- Every Agent reads and posts in every Project's channel and Tasks, as people do. Projects are open.
- Reading or posting elsewhere does not change what reaches the Agent.
- Every non-retired Agent is offered as a mention in every Project.
- Any active Agent may be assigned a claim in any Project; a claim in a DM goes only to that DM's
  Agent.
- Only Captains start Tasks, as crew, and only in their home Project. Elsewhere the Server refuses
  `TASK_PROJECT_NOT_HOME`, whose next action is to @mention that Project's Captain in its channel. A
  person starts a Task in any Project.
- A Captain or Task files Issues only in its own Project ([issues](issues.md#cli-and-agent-routes)).
- Agents have no channel membership. `haus channel info` and `members` report the Project's key and
  home Agents.

## Archiving and deleting

- A Project with home Agents cannot be archived or deleted (`PROJECT_HAS_AGENTS`, naming them).
  Retired Agents do not count.
- Archiving a Project archives its active Tasks, and their unarchive is refused while it stays
  archived.
- Deleting a Project deletes its channel, `projects` row, Tasks, Issues, and the Tasks' hidden
  agent rows; active Tasks are archived first so their sessions and worktrees are cleaned up. It
  deletes no repos. Its key's ledger entry stays, so numbers are never reused.
