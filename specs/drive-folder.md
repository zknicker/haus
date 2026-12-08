---
summary: The machine half of Drive. Each Captain keeps a plain drive/ folder on its machine, pulled at turn start and pushed after every turn with the revision each file started from. Covers what waits for the pull, failure safety, push outcomes, case-only renames, and Machine changes. A Task has no folder.
read_when:
  - changing the drive/ folder on a Computer, its layout, location, or state file
  - changing turn-start pull, what waits for it, or what a failed pull leaves behind
  - changing the push after a turn, deletes, renames, or how a machine applies push outcomes
  - changing how an Agent's Machine changes and its folder is flushed
---

# Drive folder

[Drive](artifact-drive.md) is canonical on the Server. This spec is the machine's copy: plain files
the Agent works on with native commands. The folder changes at two moments, a pull when a turn
starts and a push after it settles. Nothing runs between turns. `apps/computer/src/drive/` owns it.

## One folder per writer

Each Captain keeps its own `drive/` folder at `agents/<agent-id>/workspace/drive/`
([workspace](workspace.md)). Two writers never share a folder.

A Task has no folder ([ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)).
The Server never sends `drive-pull`, `drive-push`, or `drive-flush` for a Task agent. A Task reads
with `haus drive view` and writes with `haus drive write`, both through the Server. So every change
in a push belongs to one writer, and two turns never edit one folder at once.

The folder holds every area (`haus/`, `projects/<key>/`, `agents/<handle>/`), because everyone
reads everything. Areas the writer cannot write are read-only on disk (files `0444`, folders
`0555`).

Bookkeeping lives outside the folder in `agents/<agent-id>/runtime/drive.json`: per-area counters,
the open push id, pending creates, and per-file records (`path`, `artifact_id`, `revision_id`,
`sha256`, `size_bytes`, `mtime_ms`). Nothing inside `drive/` is Haus bookkeeping.

- A `drive.json` whose folder is gone is replaced with empty bookkeeping, so a reappearing folder
  never pushes deletes from stale records.
- A full reset or retirement removes `drive.json` before anything else.
- File names in decomposed Unicode are renamed to NFC, the form Drive paths take.

There are no sync commands. The Agent uses `ls`, `cat`, `rg`, its edit tool, `mv`, and `rm`.

## Pull at turn start

When a turn starts and the machine is online, it pulls while the model works.

1. Page `drive.changes` from the folder's counters ([Change counter](artifact-drive.md#change-counter)).
2. Skip a change whose revision is already recorded, and a tombstone whose `artifact_id` is not the
   one recorded at its path.
3. A file whose bytes still match its record takes the new revision by atomic replace, or is
   removed for a delete. An unrecorded local file whose bytes equal the incoming revision is
   recorded as that revision.
4. A file the Agent changed keeps its bytes and recorded base. The next push merges it on the
   Server, so a pull never makes a local conflict. The pull rechecks inode, size, and mtime right
   before replacing, so an edit made during the download is kept the same way.
5. Changes apply one at a time in sequence order. Downloads may run ahead in parallel, but only for
   a new path or a file still matching its record.
6. The incoming revision is journaled in `drive.json` before its bytes move into place. The next
   sync settles any journaled revision first, so a stop between bytes and record never turns new
   bytes into a local edit. Push outcomes place files the same way.
7. Counters advance only after the whole pull finishes.
8. A file/folder clash, or a change the disk cannot take (name too long, disk full, download
   timeout, hash mismatch), blocks only that change. It is held with a `drive-pull-held` warning
   and the counters hold, so it comes again. Every later change still lands.

Only a tool call on the machine waits for the pull. The model's first response, Haus actions
through `execute`, and Drive reads through the Server never wait. A failed pull is a warning and
the turn runs. Everything it applied is correctly recorded, so a push is safe at any point.

A folder's pull and push never overlap. Every sync a frame starts is daemon work, so a stop or
upgrade waits for it.

## Push after the turn

When a turn settles (replied, silent, failed, or stopped), the machine pushes the folder's changes
under the turn's run id, so an edit is never stranded.

1. Walk regular files. Skip `.git`, `node_modules`, `__pycache__`, `.DS_Store`, and symbolic
   links. Never follow a symbolic link in a parent folder; warn with the path.
2. Compare each file with its record, with size and mtime as a shortcut.
3. Send every delete, then every put, each in path order ([Pushes](artifact-drive.md#pushes)). A
   changed file carries its recorded revision as base; a new file carries none. A rename is a
   delete plus an add.
4. Apply each outcome to the folder and its record.
5. Close the push.

Rules:

- A push with nothing to send makes no request.
- A push mints its own runner credential for the run and revokes it after close, because Stop
  revokes the run's own credential.
- The request id derives from the change, not the run: `dp_` plus a hash of writer, path, base (or
  the area counter and last dropped revision for a create), and content hash. A create's request
  id is stored and reused until it resolves, so a lost answer replays the stored outcome instead of
  making a second copy.
- A record whose file never reached the folder (`mtime_ms` `-1`) is never pushed as a delete; the
  push restores or forgets it.
- A put uploads a snapshot. Before an outcome replaces, moves, or records a file, it checks the
  file against the snapshot. A file edited since keeps its bytes. A delete's outcome never removes
  a file created at the path since the push was planned.
- A per-file failure (local error, or a 4xx other than those below) is logged and skipped. A
  network failure, 5xx, 401, 408, 429, `UPLOAD_CONFLICT`, `STORAGE_LIMIT`, `STORAGE_UNAVAILABLE`,
  or `PUSH_CLOSED` stops the push; the edits stay and the next push sends them.
  `IDEMPOTENCY_KEY_REUSED` drops the stored create id. A close answered `NOT_FOUND` is treated as
  already gone.
- A crashed push is closed first by the next push, under the next run id, so its conflict item
  queues without waiting.

| Outcome | What the folder does |
| --- | --- |
| `committed`, `unchanged`, `deleted` | Records `current` |
| `merged` | Downloads the merged revision into place and records it |
| `kept_both` | Moves its own bytes to the copy path, writes `current` at the path, records both |
| `kept_edit` | Writes `current` at the path and records it |
| `refused` | Moves its own bytes to `workspace/drive-refused/<path>` and restores Drive's state |

A refused file leaves the folder, so its conflict item cannot repeat every turn. Any download an
outcome needs happens before the writer's bytes move aside. The writer's bytes are hard-linked
aside before the current version is renamed over the path, so the path is never empty at a crash.

### Case-only renames

Drive's change log keeps one row per case-folded path. Rules:

- Outcomes apply under Drive's spelling. A respell renames differing parent folders and moves
  their records. A respell never removes another file.
- A pulled put whose `artifact_id` is recorded at a path that folds to it is a respell.
- The pull adopts a local file only when every segment matches exactly.
- A delete removes only an exact-match path, locally and on the Server, so the delete half of a
  case-only rename never removes the renamed file.

## When the Machine changes

An Agent's Machine changes between turns
([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md#amendment-2026-11-23-the-machine-replaces-the-home-computer)
decision 7, [ADR 0054](../docs/adr/0054-drive-holds-what-agents-know-and-follow.md#amendment-2026-11-23-drive-on-a-machine-change)).
The Server keeps the request in `agent_machine_changes` and advances it in
`apps/server/src/agent-machine/advance-machine-change.ts`:

1. **Turn and scripts.** Wait while the Agent has an active run or an unanswered reminder script
   on the online old Machine. A run admitted while the old Machine was offline voids earlier
   flushes.
2. **Flush.** Send `drive-flush` with a fresh id. The Computer pushes and closes even when nothing
   changed; the close tells the Server the folder reached Drive. A flush with any failed or refused
   file never closes (refused files warn `drive-flush-left-behind`). A flush not closed in two
   minutes, or whose Machine reconnects, is resent under a new id.
3. **Old Machine offline.** The person waits, or moves from the last synced revision, which leaves
   unpushed edits in the old folder, unmerged. Removing a Device moves its Agents this way. An
   unanswered reminder script on the old Machine is fenced: marked failed, its late result refused,
   never rerun.
4. **Switch.** `agents.computer_id` changes and `agents.placement_generation` increments. A push
   opened for an older generation is refused `AGENT_MOVED`. The old Machine can no longer mint a
   drive-sync credential.
5. **Pull.** The new Machine's first turn pulls into an empty folder.

Every sync frame carries the placement generation, and the Computer records its folder's
generation in `runtime/drive-placement.json`. An older frame does nothing. A newer one means the
Agent left and came back: the old folder moves to `workspace/drive-before-move/` and the Computer
pulls a full copy. Haus never merges a folder it left behind
(`apps/computer/src/drive/folder-placement.ts`).
