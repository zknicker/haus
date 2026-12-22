---
summary: The folder a Task works in on a person's Mac. Haus runs the repo's own setup when it makes the worktree, runs and stops the commands the repo declares, gives each Task ten ports and finds the app that is listening, opens the folder in local apps, searches its files, and counts what changed. Also who may do each, and the taskWorkspace API.
read_when:
  - changing how a Task's worktree is set up, or what the checkout receipt says about it
  - changing run commands, ports, preview URLs, run output, or how runs are stopped
  - changing which files declare setup or run commands
  - changing who may run commands in a Task's worktree or open its folder
  - calling taskWorkspace from the App
---

# Task workspace

A Task that works in a repo has a git worktree on one Mac. The workspace is that folder and what
runs in it ([ADR 0068](../adr/0068-a-task-is-a-workspace-you-can-see-run-and-ship.md)). Haus
Computer owns all of it; the Server checks who is asking and passes the request on. Nothing about it
is stored on the Server.

## Commands a repo declares

Haus reads three files at the root of the worktree and has no format of its own.

| File | Setup | Run commands |
| --- | --- | --- |
| `conductor.json` | `scripts.setup` | `scripts.run` |
| `.codex/environments/environment.toml` | `[setup].script`, or an older top-level `setup_script` | each `[[actions]]` `name` and `command` |
| `.claude/launch.json`, comments allowed | none | each `configurations[]` `name`, `runtimeExecutable`, `runtimeArgs` and `port` |

Setup comes from the first file that has one. The run commands of all three are listed, and the same
command line appears once. A file Haus cannot read, or with a command over 4,000 characters, is
skipped, and the workspace says which file and why. The files are read again on every request, so an edit in the worktree shows at once.

## Setup

Setup runs once, when `haus repo checkout` makes a new worktree for a Task. The checkout waits for it,
so it finishes before the Task's first turn, and the receipt says that it ran or carries its last
lines if it failed. A failure never stops the turn. The checkout waits about 10 minutes. A longer
setup keeps going, and the receipt says so. Haus stops a setup after 15 minutes.

A person can run setup again at any time. Haus does not set up a Captain's worktree. A Task worktree
that Haus has not set up shows setup as `not-run`.

## Runs

A run is one declared command, started in the worktree. Starting a command that is already running
returns that run. Setup and runs both use the environment of the person's own login shell, not Haus
Computer's, so `bun`, `node` and `dev-port` resolve and no Haus credential or git token is passed on.
Haus adds:

- `HAUS_PORT`, `CONDUCTOR_PORT` and `PORT`: the first of the worktree's ten ports
- `HAUS_WORKSPACE_PATH` and `CONDUCTOR_WORKSPACE_PATH`: the worktree

Stopping a run ends everything it started, including processes that moved to a group of their own.
Haus asks first and forces what is left after 5 seconds. It lists what a live command has started every
20 seconds, and ends a process only if its start time still matches. Output is kept in memory, newest last, up to
100,000 characters.

Runs end when Haus Computer stops, restarts or updates. They are then listed as exited with no exit
code, and anything a crash left running is ended at the next start. Archiving the Task ends its setup
and runs, and its runs leave the list. If the Mac was offline at the time, that happens when it
reconnects. A worktree with a live run or setup is never swept.

### Ports

Each worktree gets ten ports in a row between 13000 and 18999, written beside its marker, so a Task
keeps them. Haus skips a block that another worktree on the Mac holds or that something is listening on.

Some repos pin a port, so Haus looks at what a run's processes really listen on. Its address is
`http://localhost:<port>` for the assigned port if it is open, then for one that answers with a page.
Haus stops looking once the answer settles, or after 3 minutes. Reading the workspace looks again.

When a run exits because its port is taken, the run names the port and what holds it: another Task,
or a process.

## Folder, files and changes

- **Open** opens the worktree in Finder, Terminal, or an installed Cursor, Ghostty, VS Code, Warp,
  Xcode or Zed.
- **Files** finds up to 50 paths by name among tracked files and new ones git does not ignore.
- **Changes** counts files, added lines and removed lines against the point where the branch left its
  base, including work that is not committed.

The Mac works out every folder from the Agent and the repository. It never takes a path from the
Server.

## Who may do what

| Action | Who |
| --- | --- |
| Read the workspace, its files and run output | Anyone who can open the Task's chat |
| Run, stop, set up | Anyone who may message the Task, since they could ask its agent to |
| Open the folder | Only the person who attached that Mac |

An archived Task starts nothing until a message restores it. A Task with no chat refuses all of these.

## API

`taskWorkspace` takes `{ serverId, taskId }` plus what each call names. Contracts are in
`packages/haus-api/src/task-workspace.ts`.

| Procedure | Adds | Answers |
| --- | --- | --- |
| `get` (query) | | `ready` with `canOpen`, `canRun` and the workspace, or `no-repo`, `offline`, `outdated` |
| `files` (query) | `repository`, `query` | `{ paths }` |
| `output` (query) | `runId` | `{ text }` |
| `run` (mutation) | `repository`, `commandId` | `{ run }` |
| `stop` (mutation) | `runId` | `{ done: true }` once everything has ended |
| `setup` (mutation) | `repository` | `{ done: true }` once it has started |
| `open` (mutation) | `repository`, `app` | `{ done: true }` |
| `onChanged` (subscription) | takes `{ serverId }` | `{ serverId, taskId }` |

- `offline` and `outdated` are states of `get`. `outdated` also covers a Mac that is installing an
  update. The other calls refuse with a sentence a person can read.
- `onChanged` fires when setup or a run changes state, a port appears, or the Task's turn settles. It
  reaches people who can open the Task's chat. It does not fire for new output lines or for the Mac going on or offline; `computer.onUpdated` covers
  the second.
- `ready` can have no checkouts yet: the Task has a repo and its first turn has not checked it out.
