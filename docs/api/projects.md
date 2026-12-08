---
summary: The Project tRPC procedures (`project.create`, `project.update`, `project.list`, `project.onUpdated`), their inputs, results, refusal codes, and the key rule the Server applies, plus the Server-level repo list (added by name), each Device's Repos folder and repo folders, and the clone a checkout makes (ADR 0060, ADR 0064).
read_when:
  - calling or changing `project.create`, `project.update`, `project.list`, or `project.onUpdated`
  - creating or renaming a channel, or changing its description, icon, color, or key
  - handling `TASK_KEY_TAKEN`, `PROJECT_KEY_FIXED`, `PROJECT_HAS_AGENTS`, `PROJECT_NAME_FIXED`, or `COVE_HOME_FIXED`
  - reading a Project's home Agents or moving an Agent's home (`agent.setHome`)
  - calling or changing `repo.list`, `repo.add`, `repo.remove`, `repo.reachable` or `repo.branches`
  - calling or changing `computer.repos`, `setReposFolder`, `scanRepoFolders`, `linkRepoFolders`, `changeRepoFolder`, `removeRepoFolder`, `repoFolderStates`, or `/computer/repos/*`
  - changing the `repo-checkout` gate, its folder or clone source, or the git credential gate
---

# Projects API

A Project is its channel ([specs/projects.md](../../specs/projects.md)). The contracts live in
`packages/haus-api/src/project.ts`; the procedures in `apps/server/src/haus-api/project/`; the
product logic in `apps/server/src/projects/`. Every procedure runs for an active member of
`serverId`. Agents never create or edit Projects.

| Procedure | Input | Result |
| --- | --- | --- |
| `project.create` | `projectCreateInputSchema`: `serverId`, `name`, `key?`, `description?`, `icon?`, `color?` | `{ chat, project }` |
| `project.update` | `projectUpdateInputSchema`: `serverId`, `chatId`, and any of `name`, `description`, `icon`, `color`, `key`; `null` clears a description, icon, or color | `{ chat, project }` |
| `chat.updateAllChannel` | `allChannelUpdateInputSchema`: `project.update`'s input without `key`, on the `#all` chat | `{ chat }` |
| `project.list` (query) | `projectListInputSchema`: `serverId` | Every live or archived Project, by name |
| `project.onUpdated` (subscription) | `serverId` | `{ serverId, projectId }` on create and on every update that changed something |

`project` carries `chatId`, `serverId`, `name`, `key`, `taskKeyId`, `keyEditable` (no Task holds
the key yet), `isHaus` (the channel's `isAll`, the Haus project), and `homeAgentIds` (the
non-retired Agents whose home it is, oldest first). The channel's `Chat.participantAgentIds` is the
same set, ordered by id. `agent.setHome` moves an Agent between Projects and publishes
`project.onUpdated` for both ([Agents API](agents.md)). A Project also carries `defaultMachine`,
`{ computerId, computerName }` or null, the Machine its Tasks run on when their starter names none.
`project.setDefaultMachine { serverId, projectId, computerId | null }` sets it, refuses a Computer
that is not this Server's, and publishes `project.onUpdated`. `project.setConnection` adds an MCP
connection to a Project or removes it ([Connections API](connections.md)). A Project carries no repos
([Repos and repo folders](#repos-and-repo-folders)).

- `project.create` makes the channel, its creator's membership, its ledger entry, and its
  `projects` row in one transaction. A new Project has no Agents. Without `key` the Server
  allocates one by the key rule: `suggestProjectKey(name)` from `project-key.ts` (the name's
  letters and digits uppercased, a `P` before a leading digit, padded with `X` to 2, cut to 4),
  then `2`, `3`, ... appended on a collision, trimming the base to stay within 5 characters; a
  name with no letter or digit takes the next free `P2`, `P3`, .... Migration 0130 follows the
  same rule.
- `project.update` renames the Project's ledger entry in place while no Task holds it. It
  needs the same access as a channel write: a member outside the channel gets `FORBIDDEN`, and an
  archived channel `CONFLICT`, before anything commits.
- `#all` has no `projects` row, so `project.update` answers it `NOT_FOUND`. The App's channel
  settings save its description, icon, and color through `chat.updateAllChannel`, with the same
  access check. A new name refuses with `PROJECT_NAME_FIXED`; sending its current name is a no-op.
  It publishes `chat.onLifecycle` `updated` when a field changed.
- Both publish `chat.onLifecycle` (`created`, or `updated` when a channel field changed) for the
  chat list, and `project.onUpdated`.
- Archiving or deleting a Project goes through `chat.archiveChannel` and `chat.deleteChannel`.
  Deleting one deletes its Tasks with their Chats; cloud work they had stays and leaves them.

## Repos and repo folders

Repos belong to the Server; each Device holds one folder per repo it has
([ADR 0060](../adr/0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md),
[ADR 0064](../adr/0064-repos-are-added-by-name-and-cloned-when-needed.md)). Contracts live in
`packages/haus-api/src/repos.ts`, `repo-list.ts`, `computer-repos.ts` and
`repo-folder-requests.ts`. A repo is a lower-cased GitHub `owner/name`. A folder is `linked` (a
person's checkout, with `addedBy`) or `haus-clone` (a clone Haus made in the Device's Repos
folder); stored, a Haus clone is a row with a null `added_by_user_id`.

Refusals are `RepoFolderRefusalError` reasons: `denied` (`FORBIDDEN`), `missing` (`NOT_FOUND`),
`offline`, `conflict`, `in-use` (`CONFLICT`), and `failed` (`UNPROCESSABLE_CONTENT`), each with
text a person can read.

### Server-wide repos

| Procedure | Who | Does |
| --- | --- | --- |
| `repo.list` (query) | any member | `{ canManage, github, repos }`: the Server's GitHub facts (`not-connected`, or `connected` with `hasLiveInstallation`), and per repo the App's access and each Device folder with its kind and state (null while the Device is offline) |
| `repo.reachable` (query) | Owner, Admin | The repos the App's active installations reach (`GET /installation/repositories` with each installation's token, not the connected person's view), filtered by `query`, each with `onServer` and `private`; `truncated` past 500. `github-not-connected`, `no-installation` and `github-unavailable` are results, not errors |
| `repo.add` | Owner, Admin | Adds `owner/name` with no Device involved; `added: false` when already listed. Refuses `failed` when GitHub is not connected, no installation is live, GitHub does not answer, or the owner's installation cannot read the repo (`GET /repos/{owner}/{name}` with its token), so a typo adds nothing even on an all-repositories installation |
| `repo.remove` | Owner, Admin | Drops the repo and every Device's folder record for it. It never contacts a Device, so it neither waits for an offline one nor checks for Haus worktrees; files and worktrees stay on disk, and a later checkout or git credential request for the repo is refused until it is added again |
| `repo.branches` (query) | `repoBranchesInputSchema`: `serverId`, `repository` | Any member. `ready` with the repo's `defaultBranch` and up to 500 other `branches` (`truncated` past that), read with the owner's installation token; `unavailable` when the repo is not on the list, GitHub is not connected, no active installation covers the owner, or GitHub does not answer. Home's base-branch picker reads it |

`repo.add` and `repo.remove` publish `repo.onUpdated`; `repo.remove` also publishes
`computer.updated` for each Device that held a folder.

### A Device's repos

| Procedure | Who | Does |
| --- | --- | --- |
| `computer.repos` (query) | any member | `{ canEdit, canRemove, folders, reposFolder }`. `reposFolder` is `{ kind: 'default', path }` (the path the Device reports as `defaultReposFolder`, null until it does) or `{ kind: 'chosen', path }` |
| `computer.setReposFolder` | attacher | A path is prepared on the online Device (created if needed, checked writable) and stored as its real path; the default stores null. `null` resets with the Device offline. New clones only |
| `computer.scanRepoFolders` | attacher | The online Device scans a path: the path itself when it is a GitHub checkout, else its child folders that are. Each checkout says whether its repo is on the Server and this Device's folder for it |
| `computer.linkRepoFolders` | attacher | Each path is read on the online Device, then linked. Outcomes: `linked` (`addedToServer` when an Owner or Admin linked an unlisted repo), `unchanged`, or `refused` with `not-on-server`, `conflict` (the Device has another folder for the repo, or the path is its folder for another) or `failed` |
| `computer.changeRepoFolder` | attacher | Re-points a linked folder to a checkout of the same repo. Refuses a Haus clone (`conflict`), another repo (`failed`), and Haus worktrees of the old folder (`in-use`, naming them) |
| `computer.removeRepoFolder` | attacher, Owner, Admin | Unlinks a checkout (its files stay) or removes a clone: the online Device deletes the recorded clone's files, only when the folder is a checkout of that repo of its own whose path ends in `<owner>/<name>`, under the current or an earlier Repos folder (`failed` otherwise, record kept). Refuses while a Haus worktree of it exists, naming them |
| `computer.repoFolderStates` (query) | any member | Each folder `present`, `missing` or `other-origin`, asked of the online Device |

Folder changes publish `computer.updated` and `repo.onUpdated`; `setReposFolder` publishes
`computer.updated`. The Server asks the Device with `repo-folder-request` frames (`inspect`,
`check`, `worktrees`, `scan`, `prepare-repos-folder`, `remove-clone`).

On the machine, `haus-computer repo add <path>`, `scan <path>`, `list`,
`folder [<path> | --default]` and `remove <owner/name>` read the machine themselves and call
`POST /computer/repos/add|scan|list|folder|remove` with the person's Haus Computer login
([ADR 0022](../adr/0022-computer-login-sessions-authorize-management.md)).

### Checkouts and clones

Agents read the list with `GET /api/agent/repos` (`haus repo list`) and check out with
`haus repo checkout`, a `repo-checkout` invocation. The Server's gate refuses a repo that is not on
the list, and otherwise sets the invocation's `source`: `{ kind: 'folder', path }` when the Device
has a folder for the repo, else `{ kind: 'clone', reposFolder }` with the Device's chosen Repos
folder or null for its default. The Computer clones into `<reposFolder>/<owner>/<name>` as the
Haus GitHub App, or reuses a valid clone already there, one clone per repo per Device under a
per-repo lock, then makes the worktree. Its `invoke-result` carries `repoClone`, and the Server
records it as the Device's `haus-clone` folder before answering the runner.

The gate also sets the invocation's `session`, which names the branch: `{ kind: 'captain' }` makes
`haus/<agent-id>/<name>`, and `{ kind: 'task', shortId, title }` makes `haus/<shortId>-<slug>`
(`taskRepoBranch` in `packages/haus-api/src/repos.ts`). A Computer refuses a checkout without
`source` or `session`. An existing worktree keeps its branch, and a Task whose worktree was removed
reuses its local `haus/<shortId>-*` branch, so a renamed Task keeps the branch its first checkout
made. The receipt says how the worktree goes (a Task's at archive or after 7 days unused, a
Captain's after 7 days unused) and carries the worktree's root `AGENTS.md`, or `CLAUDE.md` without
one, cut at 16,000 characters with a line naming the file. Each session gets the rules once per
worktree; a repeat checkout in the same session says they came earlier.
`POST /api/agent/repos/co-authors` (`haus repo co-author @handle…`) answers a `Co-authored-by:`
trailer per person, from their Haus account name and email, and names who has no email.

An Agent's git on a Computer reaches GitHub only as the Haus GitHub App
([specs/github-app-connection.md](../../specs/github-app-connection.md#git-on-a-computer)). The
Computer's credential helper calls `POST /computer/github/git-credential` with the Computer
credential and `{ access: 'write', invocationId, repository }` (git inside an open Agent command,
a clone included) or `{ access: 'read', agentId, repository }` (the Computer's own cleanup fetch),
and gets `{ token, expiresAt }`: an installation token scoped to that one repo with `contents` at
that level. The repo must be on the Server's list; no folder and no Project grant of the GitHub
connection is needed. A refusal is `403 { code, error }` with `github_app_needs_access`,
`repo_not_on_server`, `agent_not_allowed` or `invocation_not_open`, and
`503 github_app_unavailable` when the Server has no App.
`GET /computer/github/bot` answers the bot's git identity, `{ name: '<slug>[bot]', email }`.

## Refusals

Project refusals carry `data.project.code` on the tRPC error.

| Code | When |
| --- | --- |
| `TASK_KEY_TAKEN` (`CONFLICT`) | The key is already a ledger entry on the Server: another Project's, or one held by Tasks |
| `PROJECT_KEY_FIXED` (`CONFLICT`) | A Task already carries this Project's key |
| `PROJECT_NAME_FIXED` (`CONFLICT`) | Renaming the Haus project's channel, which is always `haus` |
| `PROJECT_HAS_AGENTS` (`CONFLICT`) | `chat.archiveChannel` or `chat.deleteChannel` on a Project that is still some Agent's home; the message names them |
| `COVE_HOME_FIXED` (`CONFLICT`) | `agent.setHome` moving Cove, whose home is always the Haus project |
| `CONFLICT` "A channel already uses that name." | The name is taken by any channel, archived or deleted included |
| `NOT_FOUND` | The chat is not a Project on the Server |
