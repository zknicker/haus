---
summary: The Server narrows human channel delivery with bounded Jev judgments, either to the sole addressee of an unaddressed message or to the mentioned Agents alone. Low confidence, failure, or a changed snapshot keeps ordinary delivery. Every decision is audited in delivery_routing.
read_when:
  - changing semantic message routing, Jev questions, or Agent inbox recipients
  - changing how an explicit @mention in a channel is delivered
  - enabling or disabling TypeSafe channel addressing
status: accepted
---

# ADR 0030: Semantic Channel Addressing

## Context

Every Agent in a channel used to receive every human top-level message. In a channel with several
Agents, "@Blippy do X" woke Tiny too, and an unaddressed question to one Agent cost every Agent a
turn. Narrowing has asymmetric errors: excluding an Agent the author spoke to silently drops work,
while waking an extra Agent costs one turn that usually ends silent.

## Decision

- **Scope.** Only human top-level channel messages are judged. DMs, inline replies,
  Agent-authored messages, messages with attachments, nonce replays, over-long text, and channels
  with more than 32 Agents keep deterministic delivery.
- **Audience question.** For an unaddressed message, Jev (pinned `jev-1.13.0`, v2 question) picks
  one Agent, `multiple`, `human`, or `unclear`. A single Agent at confidence of at least 0.80
  becomes the only recipient. Anything else keeps ordinary delivery.
- **Sole addressing.** With one eligible Agent and one human member who is the author, the message
  is addressed to that Agent with no Jev call (`addressed_reason = 'sole'`).
- **Mention scope.** When a message mentions some eligible Agents but not all, Jev answers the
  `mention-v3` question: is it meant only for the mentioned Agents, also for others, or unclear?
  A confident `mentioned` delivers to the mentioned Agents only. Mentioned Agents always receive
  the message. Jev can only remove unmentioned ones. An announcement about an Agent ("@Piper has
  been onboarded") is not addressed to it and keeps ordinary delivery.
- **Jev never adds recipients** and never bypasses access, retirement, mute, or follow rules. It
  does not change history, claims, seen state, or reply ancestry.
- **Bounded call.** The request holds at most 16 preceding messages, the active Agents and their
  descriptions, and the current text, under 24,000 characters in total. Attachments are not sent.
  The call has a 1.5-second deadline, no retries, and runs before the write transaction. The
  transaction rechecks the snapshot. A changed sequence, Agent set, or recipient set discards the
  judgment and keeps ordinary delivery.
- **Audit.** `chat_messages.delivery_routing` records the model, question version, outcome,
  candidates, final recipients, and confidence. It holds no conversation text or credential.
  Replays and retries reuse the committed delivery and never rerun the model.
- **Rollout.** `HAUS_TYPESAFE_API_KEY` turns it on for every Server. Without it, delivery is
  deterministic. Tests inject the judgment boundary and never call the vendor.

## Consequences

- Concurrent sends can broadcast more often, because a stale judgment never applies.
- Dev Mode shows a routing label under each human message with the recipients, exclusions, choice,
  confidence, and version, read through `chat.messageRouting`. Dev Mode is display only.
- Change the question, model, or threshold only after rerunning
  `scripts/mention-scope-eval.ts` against `apps/server/src/message-routing/evals/` with zero
  wrongly-exclusive narrowings. Revisit the 0.80 threshold with hand-labeled production
  `delivery_routing` rows in the 0.70 to 0.90 band.
