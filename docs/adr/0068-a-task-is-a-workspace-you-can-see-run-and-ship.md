---
status: accepted
summary: A Task is a place to work, not only a chat. Haus shows a pull request on its own page through the GitHub App and can merge it on a person's press; a Task's Mac runs the setup and run commands the repo already declares, gives each Task its own ports, and opens its folder in local apps; the App shows the repo, branch, runs and preview. Amends ADR 0053 decision 6 (Haus never acts on a pull request) and ADR 0060 (setup scripts deferred).
read_when:
  - changing the pull request page, who may read one, or merging from Haus
  - changing a Task's setup or run commands, its ports, or how a running app is found
  - changing who may run commands in a Task's worktree or open its folder on a Mac
  - adding a new file format that declares setup or run commands
---

# ADR 0068: A Task Is a Workspace You Can See, Run and Ship

## Status

Accepted 2026-12-22 by Zach. It amends
[ADR 0053](0053-channels-and-tasks-are-the-only-places.md) decision 6 and
[ADR 0060](0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md).

## Context

Coding in other apps is a conversation around a running app. A Haus Task could change code, but a person
could not see it, run it or finish it. A pull request link opened GitHub in Haus's own
browser, which is signed out, so a private repo answered 404.

## Decision

1. **Haus shows pull requests.** Every pull request link opens a Haus page, read live through the Server's
   GitHub App installation. Any member may read a pull request in a repository that installation reaches.
   Anything else opens in the person's own browser, where they are signed in.
2. **A person may merge from Haus.** A press merges the head commit the person was looking at. If the head
   moved, Haus refuses and shows the new one. GitHub's own rules decide whether a merge is allowed. No
   Agent gains a merge tool from this.
3. **A repo declares its own setup and run commands.** Haus reads `conductor.json`,
   `.codex/environments/environment.toml` and `.claude/launch.json`, in that order for setup, and lists the
   run commands of all three. Haus has no format of its own.
4. **Setup runs before the Task's first turn**, once per worktree. A failure does not stop the turn. The
   agent and the person both see the end of its output.
5. **Each Task gets ten ports.** They reach the commands as `HAUS_PORT` and, because repos already read it,
   `CONDUCTOR_PORT` and `PORT`. Haus finds the running app by the ports its processes really listen on,
   because some repos pin one.
6. **Who may do what.** Whoever may message a Task may run and stop its commands, since they could ask its
   agent to. Only the person who attached a Mac may open a folder on its screen.

## Rejected

- **A Haus file format for commands.** A fourth one to keep in step with three.
- **Signing the built-in browser in to GitHub.** Every person would do it on every Mac, and it still leaves
  the pull request outside Haus.
- **Inferring commands from `package.json`.** It guesses, and a wrong guess runs something.
