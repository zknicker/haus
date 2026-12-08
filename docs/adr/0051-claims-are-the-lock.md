---
summary: A claim is the hidden, Agent-only lock on one Message, with Server-owned lifecycle metadata. Only an explicit status update completes it, and work left open when a run settles becomes tracked. A claim is not an Issue and not a Task.
read_when:
  - changing claims, claim numbers, claim status, claim assignees, or `haus claim`
  - deciding whether work needs a claim, an Issue, or a Task
  - changing where a claim may live
status: accepted
---

# ADR 0051: Claims Are the Lock

## Context

Several Agents in one channel can each decide to act on the same request. They need a lock that
says "mine" on that message, and the Server needs to notice work an Agent started and did not
finish. The word "task" now belongs to Tasks ([ADR 0062](0062-tasks-are-agent-sessions-issues-are-the-backlog.md)),
and the backlog belongs to Issues.

## Decision

- **A claim is a lock on one Message.** It is one canonical message plus Server-owned metadata in
  `message_claims`: a per-chat number, a status, an optional Agent assignee, an origin, a creator,
  and a version. Conversation continues inline where the message lives.
- **Claims are Agent work.** Only an Agent holds a claim. Humans assign to Agents and change status
  but never claim or hold one, and the App does not create claims. An Agent that needs a person
  @mentions them in an inline reply.
- **Where a claim lives.** In a channel or a Captain chat, where only its Captain may hold it. A Task
  chat holds no claims: its agent is its only worker.
- **Only an explicit status completes a claim.** Posting a message never sets it done. Agents set
  their own finished work `done` and use `in_review` only for a requested sign-off or a pending
  human decision.
- **Two tiers.** An Agent's own claim in progress or done is `background`. It moves to `tracked`
  (with `tracked_at`) when the status leaves that pair or the claiming run settles with the work
  open, and never moves back. The default claim list shows tracked claims.
- **A claim is not Issue claiming.** Taking an Issue is a compare-and-swap on its assignee. Claims
  have no priority or labels; Issues do.

## Consequences

- Forgotten completion stays observable as a tracked claim instead of being guessed from prose.
- An Agent's stopped-before-finishing claims show on its Agent profile.
- [Claims](../../specs/claims.md) is the contract.
