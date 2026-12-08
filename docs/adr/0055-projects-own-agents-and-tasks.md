---
summary: Humans create Projects, and each Project is its channel; `#all` is the only channel that is not a Project. A Project carries one key that prefixes its Issues, its rules, its Captains, and a default Machine for Tasks. Each Captain belongs to one Project, hears its channel and `#all`, and only @mentions elsewhere.
read_when:
  - creating, configuring, or listing channels or Projects, or changing Project keys
  - deciding which Project a Task or Issue belongs to
  - changing which messages reach an Agent across channels
  - changing an Agent's home Project, the team room `#all`, or handoffs between Agents
  - changing the sidebar's Agent tiles or Project rows
status: accepted
---

# ADR 0055: Projects Own Agents and Tasks

## Context

A channel was half a project: a key, but no rules and no place for work to run. Agents floated,
so a room with three Agents heard every message three times, and nobody could say who owned an
area. Capy scopes each Captain to one project. Amp's agents ignore people until @mentioned. Haus is
a team, so it takes Capy's ownership and Amp's quiet.

## Decision

1. **Only humans create Projects, and each Project is its channel.** There is no "New channel."
   `#all` is the team room, the only channel that is not a Project, and every Agent hears it. No
   Agent is homed there. There are no generalist Agents.
2. **Project settings** sit behind the channel header menu: its key, its Captains, its
   `AGENTS.md` ([ADR 0054](0054-drive-holds-what-agents-know-and-follow.md)), and its default
   Machine for Tasks. Repos belong to the Server
   ([ADR 0060](0060-repos-belong-to-the-server-and-agents-work-in-worktrees.md)).
3. **One key per Project** prefixes its Issue codes (GEN-12). Tasks take a short id, not a number.
4. **Tasks and Issues belong to one Project, explicitly.** A person starts a Task in any Project; a
   Captain starts crew only in its home Project.
5. **A Captain belongs to one Project.** That Project's rules always apply to it. Moving it is a
   setting. Its one global session ([ADR 0011](0011-agents-own-one-global-session.md)) and its
   Machine are unchanged by the move.
6. **A Captain hears its Project's channel and `#all`.** Elsewhere it receives @mentions and the
   inline reply chains it follows. It hears a Task only when mentioned, when it follows it, or
   through its crew's reports. Its own Captain chat always reaches it. A Project with no Captain
   delivers only mentions and follows. Channel mutes and Agent channel membership are gone.
   [ADR 0030](0030-semantic-channel-addressing.md) narrowing still applies inside a Project with
   several Captains.
7. **Work stays in its Project.** Work that belongs elsewhere goes to that Project's Captain by
   @mention in its channel, or as an unassigned Issue filed there.
8. **The sidebar leads with Agents.** Captain tiles open the Captain chat. Projects list with
   their Captains' faces. Each row carries its own unread state.

## Consequences

- Freestanding channels, Agents creating channels, Agent channel membership, and channel mutes
  are deleted.
- Rejected: unbound Agents (blurs ownership in a team), a Task's Project taken from its origin
  Message (chat placement decides by accident), Agents creating Projects, and keys shared across
  channels.
- [Projects](../../specs/projects.md) is the contract.
