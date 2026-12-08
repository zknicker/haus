---
summary: Agent presence. One coarse availability per Agent, derived by the Server from the Agent row and shown as a badge on the Agent's avatar.
read_when:
  - changing Agent availability, presence badges, or their labels
  - deciding where an Agent's busy state shows outside its chats
---

# Agent presence

An Agent runs one turn at a time across all its chats ([sessions](sessions.md)), so busyness is
an Agent-scoped fact. Presence is that fact, coarse and derived.

## Contract

`Agent.availability` (`packages/haus-api/src/agent.ts`) is derived per read by
`deriveAgentAvailability` (`apps/server/src/server-agents/agent-shape.ts`), never stored:

1. `stopped` when the Agent is stopped.
2. `working` while it has an active run.
3. `error` while its latest run failed (`consecutiveFailures > 0`).
4. `idle` otherwise.

`offline` is the App's value while no Agent record is loaded. A wake pause is a separate flag that
the badge reads as Paused. Presence carries no chat anchor; turns float on the session.

## Surfaces

- The App reads one Agent's presence through `useAgentPresence`, so a flip repaints only that
  badge. The badge sits on the Agent's avatar
  (`apps/website/src/features/members/agent-avatar.tsx`) with labels Online, Working, Needs
  attention, Stopped, Offline, or Paused.
- Presence stays coarse. The [Agent activity](agent-activity.md) stream owns what the Agent is
  doing now, and Chat-scoped typing is chat engagement
  ([ADR 0035](../docs/adr/0035-chat-engagement-shows-as-typing.md)), not presence.
