---
summary: Agent workspace contract. The per-Agent root on a Computer, disk capacity reporting, the Agent's Drive area and its seed, MEMORY.md delivery and the tidy pass, skills and credentials, session and full reset, and workspace browsing.
read_when:
  - changing the per-Agent directory layout on a Computer or disk capacity warnings
  - changing the Agent's Drive area, its seed files, or what a full reset clears and reseeds
  - changing how MEMORY.md is delivered, capped, or tidied
  - changing where skills and harness credentials live for an Agent
---

# Agent workspace

An Agent's loop and session run on the runner beside the Server
([ADR 0057](../docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md)). Its
Machine, a Haus Computer, keeps one local root for it, where its tool calls run:

```text
agents/<agent-id>/
  workspace/
    drive/              the Agent's Drive folder (drive-folder.md)
    drive-refused/      files Drive refused, kept by their Drive path
  home/                 HOME for the Agent's tool calls
  runtime/              Haus bookkeeping and the invocation ledger
```

The Server owns identity, configuration, membership, and each Agent's Machine. What the Agent knows
lives in Drive ([ADR 0054](../docs/adr/0054-drive-holds-what-agents-know-and-follow.md)). The rest
of `workspace/` is local scratch and the harness working directory. It is organization, not a
security boundary.

## Capacity

Workspaces are ordinary directories. There is no per-Agent disk cap, reservation, or admission
budget; the filesystem reports `ENOSPC` when storage runs out.

- The Computer reports available and total bytes at attachment and hourly. The Server keeps the
  latest sample with the live attachment, clears it on disconnect, and shows it in `computer.list`
  to Owners, Admins, and the attacher.
- Disk is low only when both under 10% and under 20 GiB remain.
- Low disk is a warning, never an execution gate. A failed measurement clears the sample and never
  blocks execution. Offline Computers show no current warning.
- The attacher's dismissible warning returns only at a worse band (10%, 5%, 2%, 1%).

Older macOS sparsebundle workspaces are converted to ordinary directories before execution
(`apps/computer/src/workspace-volumes/`). Conversion verifies content before promoting the copy
and never deletes the backup image.

## Durable knowledge

An Agent's durable knowledge is its Drive area `agents/<handle>/`
([artifact drive](artifact-drive.md#areas)):

```text
agents/<handle>/
  AGENTS.md       the Agent's own rules
  WORKER.md       rules every crew Task of this Captain reads
  MEMORY.md       capped memory, delivered in the turn input
  notes/          the deeper knowledge MEMORY.md indexes
  workbench/      pages the Agent cards in chat
  skills/         the skill library
```

Everyone on the team can read the area and Drive keeps every revision. The Agent may organize it
as its work needs.

### The seed at creation

The Server seeds a new Agent's area at creation, from either create path, before its first turn
(`apps/server/src/starter-files/`). Each file is a Haus revision written only where no live file
sits, so a seed never overwrites:

- `MEMORY.md` in the prompt template's shape. An Agent made by another Agent also gets a
  `## Standing brief from @<creator>` section.
- `AGENTS.md` with a `# <Name> rules` heading, and `WORKER.md` with `# Rules for <Name>'s crew`.
- The release-owned `visuals` skill.

Creating a Server writes `haus/AGENTS.md` the same way. Nothing seeds files after the fact.

### Memory

`MEMORY.md` is the Agent's memory
([ADR 0065](../docs/adr/0065-memory-is-an-index-and-a-tidy-pass-keeps-it-one.md)): an index of role,
standing preferences, Active Context, and one-line pointers to notes. Rules people set live in
`AGENTS.md` and `WORKER.md`. History stays in Haus chats and Tasks.

Delivery (`packages/agent-prompt/src/memory-block.ts`):

- The runner puts `MEMORY.md` in the turn input only when its content differs from what this
  session last received, so the conversation and prompt cache never grow a copy per turn. A missing
  file delivers nothing.
- Past `memoryWarningCharacters` (12,000) it arrives whole with a notice. Past `memoryCharacterCap`
  (16,000) it is cut at a line boundary with a notice asking for a rewrite now.
- The receipt advances only after a turn that carried the file or produced its current content, and
  resets on a fresh or compacted session.
- A tidy pass keeps the file an index. It runs when the session compacts or the file first crosses
  12,000 characters, at most once a day, only while the Agent is idle, in a throwaway session
  ([inbox](inbox.md#memory-tidies)).

There is no managed `NOTES.md` or `SOUL.md`, no extraction pipeline, no scheduled rewrite, and no
separate wiki.

The Server-owned description is the Agent's role line. Its conversation style and signature emoji
are Server-owned; Owners, Admins, and the Agent itself (`haus profile`) read and write them, and
other Agents cannot read them.

## Skills and credentials

- Installed skills live in the area's `skills/`. The runner lists them each turn, and host imports
  copy into the Drive folder's `skills/` ([skills](skills.md)).
- Model logins stay on the Server and the runner; a Computer holds none. The Computer never copies
  broad host configuration into the Agent root.
- Owners and Admins may read, edit, or delete an Agent's skill through the Server-to-Computer
  relay. The Server never persists `SKILL.md` bytes; edits are guarded by the reported bundle hash.
- Managed skills are reseeded by comparing held bytes with the release: a missing skill is written
  silently; a copy equal to the release this Agent was last seeded with is updated with a one-turn
  notice ([skills](../docs/features/skills.md#factory-managed-skills)); anything else, including a
  Drive edit, is left alone.

## Lifecycle

- The root survives idle periods, Computer restarts, model or runtime changes, and session reset.
  Session reset gives fresh model context and keeps the workspace and the area.
- Full reset starts on the Server: `agent.reset` deletes every live file under `agents/<handle>/`,
  increments `agents.reset_generation`, revokes the active run's credentials, and rotates the
  session in one transaction. The files stay restorable from Recently deleted.
- The Computer then discards any interrupted turn's push, waits for an in-flight push to settle, and
  clears the workspace, `home/`, and `runtime/`, keeping `drive-refused/`. The Server refuses
  stragglers with `AGENT_RESET`.
- The Server reseeds the factory files and managed skills where no live file sits. Restoring a
  deleted file whose path the seed took fails `PATH_TAKEN`.
- Retirement removes the local root after Server retirement completes.
- Canonical chat history stays on the Server. Agents recover older context through the Haus CLI.

## Browsing

The App browses the real workspace through the owning Computer. Hidden files show only with the
toggle. Sensitive files, credential directories, symlinks, and skipped heavy directories stay
unavailable regardless.
