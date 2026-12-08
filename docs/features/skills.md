---
summary: Agent skills as people and Agents see them. Each Agent's own skill library in Drive, importing a skill from a Computer, operator editing, Agent authoring with `haus skill`, and the factory-managed skills with their update notice.
read_when:
  - changing Agent skill discovery, import, authoring, or editing
  - changing factory-managed skill seeding or the skill update notice
  - changing the Skills settings surface or the Agent profile's Skills
---

# Skills

A skill is an instruction bundle in one Agent's library: `skills/` in its Drive area
(`agents/<handle>/skills/`). Skills teach; tools act. Owning a skill never grants a tool or an MCP
connection ([Connections](connections.md)). Each turn's prompt lists the library's skills by name
and description, so the Agent knows what it can read. An Agent never sees another Agent's library
or the operator's own skills. The contract lives in [Skills](../../specs/skills.md).

## Import a skill from a Computer

An attached Computer reports the skills installed in the operator's standard skill folders.
Settings → Skills is the browse-only view of those reports: one card per skill, grouped by Computer
when several report. Opening a card previews its `SKILL.md`, read live from the Computer for Owners
and Admins, and names the Agents whose library has a skill of that name. The Server keeps only the
report, never skill contents.

An Owner or Admin adds a skill from the Skills picker on an Agent's profile while that Computer is
online. The bundle is copied into that Agent's library as an independent copy that never syncs
again. A same-name copy must be removed or renamed first. An import waits for a running turn to
finish, and the profile shows accepted, applied, and failed outcomes as the Computer reports them.

## Edit a skill

Owners and Admins can open a skill from the Agent profile, edit its `SKILL.md`, or delete the
Agent's copy. A save made against a stale copy asks for a reload instead of overwriting.

Agents manage their own library with `haus skill` (`list`, `view`, `create`, `patch`,
`write-file`, `delete`). The commands resolve only inside the calling Agent's library.

> NOTE: The runner sends `haus skill` to the Server's `/api/agent/skills` routes, which
> `packages/haus-api/openapi.yaml` describes but no Server route serves since Agents moved to the
> runner. Until that is fixed, Agents edit skills as Drive files.

## Factory-managed skills

Haus ships a few release-owned skills, today `visuals`. The Server writes them into each Agent's
library as revisions authored by Haus: at creation, after a full reset, and when a Server start
finds an Agent on an older release. An edit made in Drive always stands; Haus updates only a
folder still equal to what Haus last left.

When Haus updates a skill an Agent had, the next turn carries one private notice, never a Chat
message: re-read the skill, rebuild anything derived from it, and post one short note in `#all`
only if something it relies on changed. The notice clears only after a completed turn included
it. Seeding lives in `apps/server/src/managed-skills/`, and delivery in
`apps/runner/src/turn/managed-skill-notice.ts`.

## Not built on purpose

- Running the operator's globally installed skills.
- Automatic sync between libraries.
- A Server-side store of skill contents.
- A skill marketplace.
