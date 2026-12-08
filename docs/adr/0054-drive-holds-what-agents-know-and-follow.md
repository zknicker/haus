---
summary: Drive holds the rule layers (Haus, Project, and Agent AGENTS.md, plus a Captain's WORKER.md for its crew Tasks), MEMORY.md, notes, and skills, with attributed revisions everyone can read. Each Captain keeps a plain drive/ folder on its Machine that pulls at turn start and pushes after the reply. The runner reads rules and memory from the Server.
read_when:
  - changing Drive areas, revisions, attribution, History, or Restore
  - changing how rules (AGENTS.md, WORKER.md) or MEMORY.md reach an Agent or a Task
  - changing the drive/ folder, turn-start pull, turn-end push, or Drive conflicts
  - changing what happens to a drive/ folder when an Agent's Machine changes
  - changing where an Agent writes a "from now on" rule
status: accepted
---

# ADR 0054: Drive Holds What Agents Know and Follow

## Context

The files that steered an Agent lived in a machine-local workspace only Owners and Admins could
reach, with no attribution and no restore. Haus already had a drive with paths, revisions in R2,
and compare-and-set writes. Capy keeps rules, notes, and reports in a versioned, attributed drive
but built a full sync engine to do it. Amp has no memory feature: rules people can edit outlast
facts a model remembers.

## Decision

1. **Drive is the existing drive, extended.** It keeps paths, folders, revisions, compare-and-set
   writes, and bulk pull.
2. **Three areas:** `haus/AGENTS.md` for Haus rules, `projects/<key>/AGENTS.md` for Project rules
   and docs, and `agents/<handle>/` for an Agent's own `AGENTS.md`, `WORKER.md` (rules its crew
   Tasks read), `MEMORY.md`, `notes/`, `skills/`, and deliverables.
3. **Every revision is attributed** to the Agent, Task, or person that wrote it. Each area keeps a
   change counter, and the Server answers "what changed since N."
4. **Only a Captain keeps a `drive/` folder,** on its Machine, holding every area. It persists
   between turns, and the Captain uses only native file commands on it. A Task has no folder; it
   reads and writes through `haus drive view` and `haus drive write`.
5. **Pull at turn start, push after the reply.** The pull fetches only what changed; only a tool
   call on the Machine waits for it. After the reply, each changed file is pushed with the revision
   it started from.
6. **Conflicts.** The Server merges text changed on different lines from the known base. The same
   lines or a binary keep the other version current and save the Agent's beside it as
   `<name>.conflict-<handle>.<ext>`, with one `drive_conflict` inbox item per push. People editing
   in the App get the same merge, and a real conflict shows them Compare instead of a copy.
7. **The runner reads the Server.** Rules and memory come from current Server revisions, never a
   machine, and enter the turn input when they changed
   ([ADR 0065](0065-memory-is-an-index-and-a-tidy-pass-keeps-it-one.md)).
8. **Everyone can read everything.** No privacy layer and no personal folder.
9. **"From now on" goes to a rule file:** the Agent's `AGENTS.md`, its `WORKER.md` for its crew, or
   the Project's `AGENTS.md`. `MEMORY.md` holds facts.
10. **Citations carry a revision** and open that revision in the file viewer. A file the sending
    turn changed cites the revision its push leaves.
11. **Machine change.** The folder never moves between Macs. The change waits for the turn to
    settle, asks the old Machine to push, and switches only after the push lands. If the old
    Machine is offline, the person can wait or move from the last synced revision, knowing
    unpushed edits stay on the old Mac. Each change bumps a placement generation, and a push from
    an older generation is refused.

## Consequences

- People can read, edit, compare, and restore any Agent's rules and memory.
- Deferred: held mass deletes, mounts, lazy fetch of large binaries, and History across renames.
- Rejected: a mounted filesystem or Capy-style sync engine, Syncthing, Seafile, rclone, git,
  local workspaces with a viewer, personal rule layers, private folders, and any memory feature
  beyond one file.
