---
status: accepted
summary: Every Agent reads one release-owned Haus Manual through `haus manual`, and the prompt keeps only mandatory rules.
read_when:
  - changing the Agent Manual, its topics, or recipe cards
  - deciding whether guidance belongs in the prompt, Manual, or a skill
  - changing a new Agent's starting workspace
---

# ADR 0021: Agents Share a Manual

## Context

Haus once copied Raft's onboarding recipe summaries into every new Agent's workspace, made Raft's
archetype cards an Agent creation field, and deferred a shared manual. Every Agent shipped with
practice files that drifted from each other. Raft keeps its full recipe cards in a server-hosted
manual every agent can query, and its ordinary agents start with an empty workspace.

## Decision

**Every Agent can query the Haus Manual.** It is release-owned, Server-hosted, and read-only.
`haus manual get <topic>` and `haus manual search <keywords>` require short `--intent` and
`--reason` values, which the Server logs; guidance forbids secrets in them. The Manual is an
Agent surface with no human browser. It holds product topics (the CLI families, the App, Drive,
repos, and others) and recipe cards adapted from Raft, with unsupported claims removed rather
than approximated.

**Guidance has three homes.** Mandatory operating rules live in the prompt. Expandable product
guidance lives in Manual topics. Situational judgment lives in recipe cards. The prompt points to
the Manual instead of repeating it.

**Agents start minimal.** A new Agent gets a starter `MEMORY.md` and the factory-managed skills,
with no practice files, recipe summaries, or lane notes. There is no archetype field and no
release-owned `haus-agent` skill. Skills stay: each Agent keeps its own writable skill library,
and specialized release-owned skills such as `visuals` remain skills.

## Consequences

- Recipe content has one source of truth instead of workspace copies.
- Agent lanes emerge through work; the Manual's archetype recipes inform that without becoming
  stored Agent types.
- New Servers start empty with no onboarding Agent ([ADR 0059](0059-haus-starts-empty-without-cove.md)).
