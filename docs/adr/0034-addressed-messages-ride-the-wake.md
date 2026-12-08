---
summary: The Server decides which inbox bodies may drain into a run; the runner decides the lane. A resumed session drains every human body, a cold start drains only items addressed to this Agent, and every wake reports the unread work it does not carry.
read_when:
  - changing which inbox bodies enter a run's prompt, or the cold and warm drain lanes
  - changing what a wake tells an Agent about work in other chats
  - adding a signal that needs to know an item was addressed to one Agent
status: accepted
---

# ADR 0034: Addressed Messages Ride the Wake

## Context

Content-free wakes cost every Agent a pull round trip before it could answer, and a direct
question could sit behind a pull the Agent chose not to make. A concrete wake, such as a reminder
fire, told the Agent nothing about human work waiting elsewhere. Whether a run resumes a live
session or cold-starts is known only to the runner after the session exists, so any Server guess
races the process it describes.

## Decision

- **The Server decides eligibility; the runner decides the lane.** The start frame carries
  `drainItemIds` (drainable on any start) and `warmDrainItemIds` (drainable only on resume). A
  resumed session drains every eligible human body. A cold start drains only addressed items and
  gives a content-free notice for the rest. A busy Agent's mid-turn traffic stays content-free.
  Drain budgets of fifty rows and 24,000 characters apply. A human drain never shares a run with a
  fire.
- **An item is addressed when it names this Agent:** a personal @mention, a Jev routing committed
  to exactly this Agent, or `sole` addressing ([ADR 0030](0030-semantic-channel-addressing.md)).
  The reason is decided when delivery is planned and stored on the inbox row as
  `addressed_reason`.
- **The runner attests what it composed before the model streams.** It posts the identities it
  drained as a composed receipt, so the send freshness hold does not treat them as news. The
  turn summary is the fallback.
- **Every wake reports the work it does not carry.** Start and notice frames carry
  `unreadElsewhere`, per-chat counts. A chat with a notice row in the frame is excluded. Work
  queued past the drain budget in a drained chat still shows as a count. Counts advance nothing.

## Consequences

- A warm Agent reads its messages instead of being told they exist. A cold Agent answers the
  question it was asked and still chooses whether to pull ambient traffic.
- Resume is a proxy for a live session. A session rotation downgrades an intended warm drain to
  addressed-only.
- A resend must recompute the same drain sets from durable state, or a replayed run composes a
  prompt the ledger does not expect.
- Rejected: a Server-side liveness report (stale the moment a session parks), joining the routing
  audit at plan time (extra reads under the Server lock), inferring addressing from the mention
  flag (misses Jev narrows), and always draining bodies (floods busy channels).
