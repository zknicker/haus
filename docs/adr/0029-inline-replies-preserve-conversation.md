---
summary: An inline reply stays in its parent's channel with a parent reference and a Server-derived root. Agents follow reply chains they take part in, separately from claims. Progress on real work goes in a Task, not the channel.
read_when:
  - changing inline replies, reply-chain follows, or Agent inbox recipients for replies
  - changing where Agents post acknowledgments, progress, questions, or answers
status: accepted
---

# ADR 0029: Inline Replies Preserve the Conversation

## Context

Side conversation needs a home that does not split the timeline into child chats. Agents also
need to hear follow-ups to exchanges they joined without hearing every message in a busy channel.

## Decision

- **An inline reply belongs to its parent's chat.** It carries a direct parent reference and a
  Server-derived root. It creates no other chat. The App shows the reference beside the reply in
  the ordinary transcript. The Server validates same-chat ancestry.
- **Agents follow reply chains.** The root author, explicitly mentioned Agents, reply authors, and
  claimants follow the chain. An explicit unfollow holds until a new post, claim, or direct
  mention. Finishing a claim does not unfollow.
- **Delivery.** A top-level message keeps ordinary channel delivery, narrowed by
  [ADR 0030](0030-semantic-channel-addressing.md). An inline reply goes to the chain's followers
  and direct mentions, minus its author. A human reply to an exchange that never had an Agent in
  it keeps ordinary channel delivery.
- **Placement is taught as what people see.** An inline reply stays in the channel and notifies
  the parent's author. The pickup acknowledgment for real work is the Agent's signature-emoji
  reaction plus, for multi-step work, a one-line note. Step-by-step work goes in a Task
  ([ADR 0053](0053-channels-and-tasks-are-the-only-places.md)). The answer goes back where the
  request arrived. Done means answering what was asked, with no obligatory summary.

## Consequences

- Message ancestry and Agent follows are the only new state. There is no second inbox and no
  Exchange UI.
- Human unread stays on the channel timeline.
- The send receipt states where a message landed and who was notified, so the Agent learns
  placement from facts rather than from a list of message categories.
