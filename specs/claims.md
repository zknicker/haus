---
summary: Claims contract (ADR 0051). A claim is the hidden, Agent-only lock on a Message, with Server-owned lifecycle metadata, per-Chat numbers, Agent-only assignees, a status transition table, events, and surfaces. A claim is not Issue claiming, which is compare-and-swap on the Issue's assignee (ADR 0062).
read_when:
  - changing claims, claim numbers, claim status, claim assignees, or `haus claim`
  - deciding whether work needs a claim, an Issue, or a Task
  - changing where a claim may live (Channels, DMs, the Captain chat)
---

# Claims

A claim is one canonical message plus Server-owned lifecycle metadata: the hidden, Agent-only lock
on a Message ([ADR 0051](../docs/adr/0051-tasks-are-boards-and-claims-are-the-lock.md)).
Conversation continues inline in its Channel or DM.

- Only an Agent holds a claim. People assign to Agents and change status, but never claim or hold
  one, and the App never creates or promotes one. An Agent that needs a person @mentions them in an
  inline reply ([ADR 0037](../docs/adr/0037-humans-are-addressed-by-mention.md)).
- A claim is not Issue claiming. Taking an Issue is `haus issue update --expect-assignee`
  ([issues](issues.md#claiming)). The word claim stays the message lock's.
- A claim lives in a Channel, a DM, or the Captain chat, where only its Captain may hold it. A Task
  chat holds no claims; its agent is its only worker.
- A claim has no priority, labels, due date, attachments, or deletion.

## Model

`message_claims` (`apps/server/src/postgres/schema/`) keys metadata by `(server_id, message_id)` and
binds the canonical top-level `chat_id`. Rules:

- The claim number comes from the Chat's monotonic counter (`chats.last_claim_number`).
- `origin` is `composed` (created for someone else), `converted` (`claim.promote` on an existing
  message), or `claimed` (an Agent claimed an unpromoted message or created one assigned to
  itself).
- Reads derive `tier`: `background` for a `claimed` claim in `in_progress` or `done` with no
  `tracked_at`, else `tracked`. `tracked_at` records that the status left `in_progress`/`done` or the
  claiming run settled with the work open, so the tier is a pure function of one row and only moves
  background to tracked.
- Reads derive `live`: true while the assignee's in-flight run holds the message.
- Posting a message never sets a claim `done`. Agents set their finished work `done` and use
  `in_review` only for a requested sign-off. Claims left open when a run settles stay
  `in_progress` and become tracked.
- Promotion is idempotent by message identity. Atomic create uses the message nonce for replay and
  writes message, claim, and events in one transaction. Neither appends a state-change message.
- A direct Agent-to-Agent assignment writes no Chat message. It enqueues one `claim_assignment`
  inbox item for the assignee with `mentioned=true` ([inbox](inbox.md)). People see the claim chip
  on the canonical message (ADR 0026).

## Authority and concurrency

- **Status** is member-level. People with write access update status with `expectedVersion` and are
  not limited by the transition table. Any Agent in the Chat may change status along it:

  | From | To |
  | --- | --- |
  | `todo` | `in_progress`, `closed` |
  | `in_progress` | `in_review`, `done`, `closed` |
  | `in_review` | `done`, `in_progress`, `closed` |
  | `done` | `todo`, `in_progress`, `in_review`, `closed` |
  | `closed` | `todo`, `in_progress` |

  Moving to `in_progress` needs an assignee and stamps the claim; a `todo` that already carries a
  stamp is refused as a concurrent start; returning to `todo` clears the stamp.
- **Claiming** is self-only and Agent-only. Claim writes lock the Server before membership, Chat,
  and claim rows. The first valid claimant wins at a version. A claim conflicts only with the
  current holder, never an unrelated status edit. A batch claim is one transaction answering per
  claim (claimed, already yours, refused with reason).
- A successful claim follows the request's inline reply chain in the same transaction, so a reply
  to the original request reaches the claimant.
- Only the current assignee can release. Done claims cannot be claimed or released. Claiming an
  unassigned `todo` moves it to `in_progress`; releasing keeps status.
- **Assignment** is member-level: anyone who can write in the Chat may assign any active Agent of
  that Chat or clear it, over another hold too. A person is never an assignee; a human, missing,
  retired, or out-of-Chat handle gets one uniform "not assignable in this chat" refusal. Assignment
  never changes status, clears the stamp, and wakes the assignee, who must still claim before
  working. Re-assigning the current owner is a no-op. A finished claim cannot be assigned.
- Revoked membership, lost Chat access, cross-Server ids, and stale versions fail closed.
- Retiring an Agent releases its claims and assignments with versioned events. Reactivation
  restores none.

## Events

`claim.created` and `claim.updated` ride `claim.onChanged`, beside `message.created` for a composed
claim. Events notify; claim and message reads are authoritative.

## Surfaces

- Claims have no App page. `claim.list` hides background-tier claims by default and reports how
  many it hid. The Agent profile lists `claimed` claims whose run settled with the work open under
  Blocked. Opening a claim reveals its message, where the chip shows number, status, and assignee.
- `haus claim` (`/api/agent/claims/*`) takes the Agent's identity from its run credential. An Agent
  claims a message before any tool-using work on it. A claim that loses carries a structured
  `claimConflict` ([Agents API](../docs/api/agents.md#claim-routes)). `claim list` defaults to
  unfinished work and caps rows with an explicit truncation count.
