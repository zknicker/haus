---
summary: Skills contract. Each Agent's skill library lives in its Drive area; host skill imports copy a bundle once; operators edit through the Computer relay with a hash check; the Server seeds release-owned managed skills and announces updates once.
read_when:
  - changing an Agent's skill library, `haus skill`, or skill imports
  - changing managed skills, their seeding, or the managed-skill notice
---

# Skills

A skill is a reusable instruction bundle: `SKILL.md` plus scripts, references, assets, and
templates. A tool is an executable action. Owning, importing, or discovering a skill never grants a
tool, a host capability, or an MCP connection.

## Library

- An Agent's library is its Drive area's `agents/<handle>/skills/`. Each turn the runner lists it
  through the Server (`readSkillListing` in `apps/runner/src/turn/agent-drive.ts`) and gives the
  Agent each skill's name and description. The Agent sees no other skills.
- Another Agent's library and the operator's host skill folders are never ambient inputs. The
  Claude harness loads no setting sources (`settingSources: []` in
  `apps/runner/src/claude/claude-launch.ts`), so no `.claude/skills` is read.
- Agents view, create, patch, and delete their own skills with `haus skill`.

## Host imports

A Computer reports importable bundles from the operator's standard Agent, Claude, and Codex skill
roots (`apps/computer/src/host-skills.ts`). It reports metadata only, deduplicates by canonical
path, keeps the first bundle per destination name by root precedence, skips symlinks inside a
bundle, and rejects a bundle over the file-count, depth, per-file, or total-byte limits before
copying.

An Owner or Admin imports one reported bundle from the Agent profile. The Computer durably accepts
the request, waits for the Agent's active turn to settle, then copies the complete bundle
atomically. The App shows accepted, applied, and failed from Computer reports and never infers
failure from elapsed time. The copy is independent: the host source never changes, nothing syncs
later, and a same-name skill blocks the import until it is removed or renamed.

## Operator edits

An Owner or Admin may open, edit, or delete one of an Agent's skills from its profile. Each request
goes through the Server's authenticated Computer attachment, which checks current membership and
the Agent's assignment and stores none of the relayed content. Edits and deletes carry the bundle
hash the operator saw; the Computer refuses a stale hash. Mutations wait for an active turn to
settle, replace files atomically, and publish a new inventory.

## Managed skills

Haus ships release-owned skills (`factoryManagedSkillFiles` in `@haus/agent-workspace`). The Server
(`apps/server/src/managed-skills/`) seeds them into each Agent's `agents/<handle>/skills/<id>/` as
Haus-authored Drive revisions ([Drive](artifact-drive.md#revisions)) after the
Agent is created, after a full reset, at Server start, and hourly for any Agent whose record misses
a skill or names an older release.

Each skill compares the folder against what Haus last seeded and the current release:

| Drive holds | Step |
| --- | --- |
| no live file in the folder | write the release, no notice |
| exactly the release | nothing |
| what Haus last seeded, and the release differs | write the changed files, queue a notice |
| anything else | someone edited it, so nothing |

- `agent_managed_skills` keeps one row per Agent and skill: the release applied, the folder as Haus
  left it, and any release not yet announced. Full reset deletes the rows with the area, so the
  reseed queues nothing.
- Seeding is idempotent. A file already at the release bytes gets no revision. A skill's writes land
  in one transaction and only on the heads they were planned against; if a head moved, the writes
  drop and the next run decides again.
- `GET /api/agent/managed-skills/notice` returns the caller's pending releases. The runner appends
  `managedSkillChangeText` (`@haus/agent-prompt`) after the next turn's content, and after a
  completed turn `POST /api/agent/managed-skills/notice/ack` clears each skill whose pending release
  still matches the one announced. A session reset keeps a pending notice.
