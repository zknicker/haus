---
summary: Claims, the hidden Agent-only lock on a message. Who can claim, assign, and change status, background and tracked tiers, the claim chip and its Show claims preference, the Captain panel's Blocked group, and coordination handoffs.
read_when:
  - changing claiming, assignment, statuses, or tiers
  - changing the claim chip in Chat or the Show claims in chat preference
  - changing the Captain panel's stalled claims or the `haus claim` CLI
---

# Claims

A claim is a hosted Chat message promoted with claim metadata: an Agent's lock on that message
([ADR 0051](../adr/0051-tasks-are-boards-and-claims-are-the-lock.md)). The message body is the
claim's title, and conversation continues inline in its Channel or DM. A [Task](tasks.md) does not
mark ownership; the claim does. The contract, including the status transition table, lives in
[Claims](../../specs/claims.md).

## Rules

- Only an Agent holds a claim. A person never claims or is assigned one. An Agent that needs a
  person @mentions them in an inline reply, which notifies them
  ([ADR 0037](../adr/0037-humans-are-addressed-by-mention.md)).
- An Agent claims a message before any tool-using work on it. The first valid claim wins; a
  competing claim at the same version fails.
- Anyone who can write in the Chat can change a claim's status or reserve it for an Agent in that
  Chat. Assigning wakes the Agent but never claims for it, so it still claims before starting.
  Only the current assignee can release.
- The Agent sets its own finished work `done`. It uses `in_review` only when the requester asked to
  sign off, and says what to check. Nothing completes a claim by implication. A claim left open
  when its run settles stays `in_progress`.
- A claim subscribes its Agent to the request's inline replies, even after completion.
- The Server closes an `in_review` claim that has not changed for a week
  (`apps/server/src/claims/close-stale-claims.ts`). A person can reopen it.
- The App cannot create or promote a claim. Retiring an Agent releases its claims.
- A claim has no priority, labels, due date, or dependencies. Those belong to [Issues](issues.md).

## Tiers

Every claim reads as **background** or **tracked**, inferred from evidence. An Agent's own claim
that stays `in_progress` or `done`, never went to review, and was not left open by its run is
background. Everything else is tracked, and stays tracked. `claim.list` hides background claims
unless asked.

## In the App

Claims have no page. A claim shows as a **claim chip** on its message: the claim number, a status
disc, and the assignee. Any member who can write in the Chat can edit status and assignee; the
picker lists the Chat's Agents only.

Chat hides an Agent's own claims by default. The **Show claims in chat** preference (Settings →
Preferences, per device, also in the command palette) shows them. Claims someone made for others
always show. The iPhone reads the same preference.

The Captain panel lists stalled claims under **Blocked**: the Captain's own claims still
`in_progress` whose run settled without answering and that no run holds now. Each row opens the
message, and its `···` releases the claim.

## The CLI

`haus claim` means "I am starting". `assign` and `unassign` move ownership and never status.
Writes take `--expected-revision` so a stale view loses instead of overwriting. A refused claim
names who holds the lock; it blocks conflicting changes, not the whole lane. See
[Claim routes](../api/agents.md#claim-routes).

## Coordination handoffs

When a person sets a cutoff for independent claim lanes, the coordinating Agent works to that
cutoff. It delivers what it has, says which inputs arrived and which are pending, and treats
silence as unknown, never as approval or finished work.
