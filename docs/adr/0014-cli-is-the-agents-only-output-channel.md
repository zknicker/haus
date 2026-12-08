---
status: accepted
summary: Agents speak only by running `haus message send`. Model text outside a `haus` command reaches no one, turns float on the Agent's session rather than a chat, and wakes carry content-free notices that the Agent pulls from.
read_when:
  - changing agent turn scheduling, delivery, cursors, notices, or the agent tool surface
  - changing chat timeline projection or agent status UI
  - adding an Agent capability (it arrives as a CLI verb, not a tool schema)
---

# ADR 0014: The CLI Is the Agent's Only Output Channel

## Context

Agents used to answer with a final reply that Haus posted for them. That needed `NO_REPLY`
conventions, per-message evaluation dispatch, per-turn response rows, and a per-runtime tool
schema for every product action. Raft has its agents speak only through a CLI.

## Decision

Agents speak only by running `haus message send`. Haus product actions are `haus` CLI verbs.
Web search and fetch are the runtime's own tools.

- **No final replies.** Text a model writes outside a `haus` command reaches no one.
- **Floating turns.** A turn belongs to the Agent's session, never to one chat. A wake carries
  content-free notice metadata, and bodies enter context when the Agent pulls them, except the
  addressed bodies a wake carries ([ADR 0034](0034-addressed-messages-ride-the-wake.md)).
- **Inbox delivery.** The Server plans delivery from attention rules and queues it in the Agent's
  inbox ([specs/inbox.md](../../specs/inbox.md)).
- **Exact visibility.** Pending work is a set of exact message identities, not a scalar
  horizon. Notices and wakes advance nothing.
- **The chat shows people people things.** The timeline is durable messages. Execution evidence
  is separate Agent-level state.

## Consequences

- Silence is the default and speaking is an act. The freshness gate lives once, on the send path.
- One prompt works on every runtime, because it needs only a shell.
- Every new capability is a CLI verb, not a tool-schema change. The wire contract is
  [specs/haus-cli.md](../../specs/haus-cli.md).
