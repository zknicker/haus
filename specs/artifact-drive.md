---
summary: Drive contract. Three areas (haus/, projects/<key>/, agents/<handle>/) and who writes them, attributed revisions, a per-area change counter, compare-and-set writes that merge clean text, machine pushes that keep both versions of a real conflict, citations bound to revisions, retention, and the Drive page's History, Compare, and Restore.
read_when:
  - changing Drive (Files) paths, folders, listing, publish, move, delete, restore, or retention
  - changing Drive areas, who may write an area, or revision attribution
  - changing the per-area change counter or drive.changes
  - changing the Server three-way merge, kept-both conflict copies, or the drive push routes
  - changing how a message cites a Drive file
  - changing the Drive page, History, Compare, or Restore
---

# Drive

Drive holds what Agents know and follow
([ADR 0054](../docs/adr/0054-drive-holds-what-agents-know-and-follow.md)). People see the Drive
page; Agents use `haus drive`. Wire names keep `artifact`. Contracts live in
`packages/haus-api/src/drive.ts`, `artifact-path.ts`, and `artifact-batch.ts`.

Drive is Server-hosted and canonical. Each Captain keeps a plain `drive/` folder on its machine
that pulls at turn start and pushes after the turn ([Drive folder](drive-folder.md)). A Task has no
folder: it reads with `haus drive view` and writes with `haus drive write`. There is no mount, no
background process, and no continuous sync.

## Areas

```text
haus/AGENTS.md                                Haus rules
haus/…                                        team files
projects/<key>/AGENTS.md                      Project rules
projects/<key>/…                              Project docs
agents/<handle>/AGENTS.md                     the Agent's own rules
agents/<handle>/WORKER.md                     rules every crew Task of this Captain reads
agents/<handle>/MEMORY.md                     memory index (ADR 0052, 0065)
agents/<handle>/notes/ …                      notes and the rest of its durable workspace
agents/<handle>/skills/                       its skills
agents/<handle>/reports/ renders/ handoffs/   Task deliverables
```

- Every live path sits in an area. A path under `projects/` names one of the Server's Projects by
  key, archived and deleted ones included. A path under `agents/` names one of its Agents, active
  or retired. Any other path is `INVALID_PATH`. No file sits directly in `projects/` or `agents/`.
- Area prefixes, keys, and handles compare without case and are stored in canonical spelling.
- Creating a Project writes `projects/<key>/AGENTS.md` as Haus, never over an existing file.
  Changing a Project's key moves its folder in the same transaction.
- `agents/<handle>/` names the active Agent with that handle, otherwise the most recently retired
  one. When a new Agent takes a retired Agent's handle, the create moves the retired Agent's files
  to `agents/<handle>.retired-<id>/` in the same transaction. The new Agent starts empty and never
  inherits the old one's rules or memory.
- **Access.** Everyone reads every area. People write every area. An Agent writes `haus/`, every
  Project, and its own `agents/<handle>/`; another Agent's area is `FORBIDDEN`. Delete needs write
  access to the file, and a move needs it at both ends. Access is checked when a write reserves
  storage and again when its upload lands, against the path the file has then.

## Paths and folders

`packages/haus-api/src/artifact-path.ts` owns the path rules for API validation, Server, CLI, and
App. Paths are unique by a case- and NFC-folded key, and no live file may be a prefix-ancestor of
another. A new path adopts the stored casing of the folders it lands in. Artifact ids, revision
ids, object keys, and `art_` links never change when a path does.

A folder is a path prefix. There are no folder rows and no empty folders. Listing returns exact
folder totals independent of the page, and every order ends on the artifact id so offset pages
neither repeat nor skip.

## Revisions

Each revision records its `author` (an Agent, a person, or Haus), its `task_id` (the Task whose chat
the pushing run answered in, else null), its `base_revision_id` (what the writer started from), and
its `parent_revision_id` (the head it was committed on). A revision whose base differs from its
parent was merged. The writer comes from the credential, never the request body. The Server sets
every id, counter, and timestamp.

Haus authors the managed skills it seeds and each new Project's `AGENTS.md`. Such a file still
names an Agent or person as its `creator`, because deployed CLIs parse `creator` strictly.

## Change counter

Each area keeps one counter that only grows. Every committed change takes the next value: a
revision, a delete, and a restore take one each. A move inside an area is a delete plus a put, so it
takes two; across areas it takes one in each. A batch takes what its files would one at a time.

One change row per path key per area holds the latest sequence and state. A delete leaves a
tombstone. Rows are never pruned, so any counter has an exact answer. Change rows and counters
commit in the write's transaction under the Server row lock, so no reader sees a counter without
its changes.

`drive.changes` (and `GET /api/agent/drive/changes`) answers what changed since a counter per area.
It lists every area with its current counter, so a caller learns of new Agents and Projects from
any call. Pages are ordered by area then sequence. The first call fixes `until`, and later pages
return only changes at or below it, so concurrent writes cannot keep a caller from finishing.

## Writes

A free path creates a file. A free path whose base names a file deleted since brings that file
back. An occupied path adds a revision only when the base equals the head, when the base is an
older revision and the merge below succeeds, or with `replace: true`. Anything else fails 409
`REVISION_CONFLICT` with `current`, the live head the write lost to (following the base's file to
its current path), or null when nothing has published.

The head is checked when the write reserves storage and again when its upload lands, under the
Server row lock. Two writers from one base both upload; the first to land wins, and the second
merges or fails. `request_id` retries return the first attempt's revision; reusing one for a
different request fails `IDEMPOTENCY_KEY_REUSED`.

### Merging a stale base

The Server merges base, head, and incoming bytes when all three are text: valid UTF-8, no NUL, at
most `artifactTextMaxBytes`. Diffing follows git's `xdiff` Myers diff, and regions that overlap or
touch conflict as `git merge-file` decides. The same change on both sides is not a conflict. A
clean merge commits under the row lock against the head the lock sees.

A merge fails when regions conflict, any side is not text, or the base is gone. **An edit always
beats a delete**: a write onto a file deleted since its base brings it back, and a delete of a file
changed since its base leaves it in place.

## Pushes

A machine sends one turn's changes as one push. The push id is the turn's run id; the Server takes
the Agent and the Task from that run. Push routes accept any live runner credential of the pushing
Agent, because the run credential ends when the turn settles, but `push_id` must name a run
dispatched to that Agent.

Each put or delete answers one outcome with `current`, the revision now at the path, or an explicit
null. Drive never invents a revision or an author.

| Outcome | When | What Drive holds after |
| --- | --- | --- |
| `committed` | The base is the head, or the path was free | The incoming bytes |
| `merged` | A stale base merged cleanly | The merged bytes |
| `unchanged` | The bytes equal the head | The head |
| `deleted` | A delete whose base is the head, or nothing to delete | A tombstone, or nothing |
| `kept_both` | A failed merge, a create at a filled path, or a base whose file moved away | The other version at the path and the incoming bytes in a copy |
| `kept_edit` | An edit met a delete, on either side | The edited file |
| `refused` | Path rules, area access, a file and folder clash, size, content type, or `AGENT_RESET` | Nothing new |

- Path rules apply after parsing, so a bad path is `refused`, not a 400.
- A base whose file moved to another path keeps both with reason `base_gone`: the moved file stays,
  and the incoming bytes land in a copy beside the pushed path, so a person's move during an edit
  never splits the file. Only Computers new enough to handle it get `base_gone`
  (`apps/server/src/drive/push/moved-file-guard.ts`).
- A delete onto another file than its base, or onto a case-variant spelling of the live path,
  deletes nothing.
- A transient failure (storage unavailable, `STORAGE_LIMIT`, an upload still in flight) stores
  nothing, so the machine sends the file again.
- **Copies** are named `<stem>.conflict-<handle>.<ext>`, then `-2`, `-3`. A copy is an ordinary new
  file by the writer with no base. It is resolved by merging into the original and deleting the
  copy.
- Machines send deletes before puts, so a case-only rename frees its key first. A rename is a
  delete plus an add.
- **`request_id` derives from the change, never the run**: writer, path, base, and content hash,
  plus the pulled area counter for a create. A repeat after a lost answer, even in a later push,
  returns the stored outcome and never makes a second copy or conflict item. Metadata is compared
  before the body is read.
- A push closes on `close` or when the writer opens its next push. A closed push refuses new
  requests with `PUSH_CLOSED`, and the machine sends the file next time.
- A full reset increments the Agent's `reset_generation`. Each run and push records its generation,
  and a push from an older one is refused with `AGENT_RESET`, so an interrupted turn cannot revive a
  file in the reseeded area. Those refusals stay out of the conflict item.
- On close, any `kept_both`, `kept_edit`, or `refused` outcome queues one `drive_conflict` item
  ([Agent inbox](inbox.md)).

## Citations

A message cites a Drive file with `[label](drive://<path>)`. At send the Server parses links with
the same GFM parser the App renders with, so links in code and images never cite. It keeps each
path once, at most 100 per message, and stores `{ path, artifactId, revisionId }`.

An Agent cites files its turn wrote, and the push runs after the turn. So the citation binds to the
head at send, and when the run's push closes, each cited path that push changed moves to the
revision it left; a kept-both moves to the writer's copy. A path that does not exist yet has null
ids until the push creates it. Citations keep ids, so they survive moves. A purged revision opens
the current one and says the cited one is gone.

## Retention

- The current revision is always kept.
- A replaced revision up to `artifactTextMaxBytes` is kept for the life of the file, so rule and
  memory history never expires. A larger one is deleted seven days after replacement.
- A deleted file keeps every revision for 30 days, then its revisions are purged and its tombstone
  stays. Every soft delete records who deleted it.
- A delete turns off the file's public link, so a restore never re-exposes it.
- `artifact.restore` brings a deleted file back at its last path, or fails `PATH_TAKEN`. A restore
  never merges and fails `REVISION_CONFLICT` if the head moved.

## Moves and batches

`artifact.move` moves a file or every file under a folder in one transaction that rewrites paths
only. The destination must be free (`PATH_TAKEN`) and may not sit inside the source or under a live
file (`PATH_CONFLICT`). Case-only renames are allowed. A single-file move may carry a base that must
equal the head; a folder move takes none.

`artifact.moveMany` and `artifact.deleteMany` act on up to `artifactBatchMaxItems` items. A move
batch commits all or nothing. A delete batch deletes what the caller may write and reports the rest
as forbidden or missing. Each committed batch announces one `artifact.onUpdated` with a null id.

## Drive page

- The root lists Haus, Projects, and Agents. Folders and files open in one split workspace with the
  tree on the left and the folder list or file on the right.
- Text and Markdown edit in place. Markdown edits as rendered text only when the editor writes the
  file back byte for byte; otherwise it renders read-only and View source edits it. Unsaved edits
  survive navigation in the App's draft store.
- History lists revisions with author and Task, marking merged revisions. Compare diffs any two
  text revisions client-side from `artifact.text`. Restore publishes an older revision as the new
  head. Recently deleted lists a folder's deleted files from the last 30 days.
- A person's save carries its base. A failed merge refuses the save and opens Compare between the
  person's text and `current`, because the person is there to resolve it.
- The page stays live through `artifact.onUpdated`. Machines subscribe to nothing.

## Not built

Fetching large files on first use, history that follows a rename, and held mass deletes. Out of
scope: mounts, continuous sync, empty folders, private folders, and a personal rules layer.
