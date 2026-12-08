---
summary: Repos belong to the Server, added by name from what the Haus GitHub App can reach. Each Device holds a Repos folder for clones Haus makes when needed, plus optional linked checkouts. Agents and Tasks work in git worktrees outside the folder, push as the Haus GitHub App, and unpushed work is never deleted.
read_when:
  - changing the Server's repo list, Haus → GitHub, or Haus → Repositories
  - changing a Device's Repos folder, linked checkouts, or clone-when-needed
  - changing `haus repo checkout`, Task-start checkout, worktree paths, branches, or commit identity
  - changing worktree cleanup, or what a Machine change does to worktrees
status: accepted
---

# ADR 0060: Repos Belong to the Server, and Agents Work in Worktrees

## Context

Repos used to be attached per Project and linked per Computer, so a person had to wire a repo to
a Project and a folder before any Agent could touch it. Claude Code and Codex already run git
worktrees of a person's repos every day, sharing `.git`. Capy lets a Captain read, edit, commit,
push, and open pull requests as its GitHub App.

## Decision

1. **A Project is an area of work, not a repo.** No Project carries repos.
2. **GitHub is about access.** One Haus GitHub App per Server gates clone, fetch, push, and pull
   requests for Captains and Tasks alike. Its connection and installations live at Haus → GitHub
   ([ADR 0045](0045-github-is-a-built-in-connection.md)).
3. **Repositories is what Haus knows.** The Server's list of GitHub `owner/name` (lower-cased) is
   Server-wide. Owners and Admins add a repo by name from a picker of what the App's installations
   reach; adding reads the repo on GitHub and refuses one it cannot read. Removing takes the repo
   and its folder records off the list, leaves files on disk, and never contacts a Device.
4. **Devices are where repos live.** A Device's folders are `linked` (a person's own checkout,
   which only the attacher links) or `haus-clone`. Each Device has one Repos folder for clones,
   by default `<dataRoot>/servers/<serverId>/repos`. Re-pointing, unlinking, or removing a clone
   refuses while a Haus worktree of it exists. Unlinking leaves files alone. Removing a clone
   deletes only the folder the Server recorded as that clone.
5. **Clone when needed.** `haus repo checkout` and the checkout at Task start work for any repo on
   the Server's list on any Device the agent may use. With no folder there, the Device clones into
   `<reposFolder>/<owner>/<name>` with the App's credentials, once, and later checkouts reuse it.
   A repo not on the list refuses and says an Owner or Admin adds it.
6. **Worktrees, outside the repo,** at `<dataRoot>/servers/<serverId>/worktrees/<agent-id>/<owner>/<name>/`.
   Outside the repo so the person's `git status` and watchers never see them, under the Server's
   partition so two Servers never share one, and keyed by agent id so one prune covers all. A
   Captain's branch is `haus/<agent-id>/<name>`. A Task's branch is `haus/<shortId>-<slug>`, and
   its commits carry `Haus-Task` and `Haus-Issue` trailers. A Task may check out several repos.
7. **Agents do everything a Capy Captain does** in a worktree: read, edit, build, test, commit,
   push its branch, and open a pull request. Pushes use an installation token the Server mints for
   that repo, never a personal login on the Mac. The bot is the commit author, and each person the
   turn is acting for is a `Co-authored-by:` trailer.
8. **Unpushed work is never deleted.** A worktree is clean when it has no uncommitted or untracked
   changes and every commit is on a remote-tracking ref after a fresh fetch. A Captain's clean
   worktree goes 7 days after last use. A Task's clean worktrees go at archive. A worktree with
   unpushed work stays and the Device page lists it.
9. **Worktrees stay on the old Mac** when an Agent's Machine changes. Only pushed work carries.
   The Agent checks out again on the new Machine, and "Change machine" says so first.

## Consequences

- A shared `.git` means an agent can move the person's branches or write hooks and config that
  run the next time the person uses git in that folder. This is accepted, because the Claude Code
  and Codex worktrees people already run share `.git` the same way. Linking a folder discloses it.
- Agents and the person contend for git locks; the Device's own git steps retry a lock error a
  bounded number of times.
- If a person deletes a linked folder, its worktrees break. Haus checks the folder before each
  checkout, shows it missing, and never deletes a broken worktree on its own.
- Deferred: "As me" commits (needs per-person GitHub sign-in) and carrying uncommitted work across
  Macs.
