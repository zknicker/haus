---
summary: An Agent's accepted run shows as typing in every chat whose human messages it has read and not yet answered. Engagement is derived from durable visibility, announced as volatile events, and ended by a --done send or turn settlement.
read_when:
  - changing the typing strip above the chat composer, or which runs count as engaging a chat
  - changing chat.engagement events, the chat.engagements read, or chat.onEngagement
  - changing `haus message send --done` or which sends end engagement
  - considering suppressing typing for messages judged not to want a reply
status: accepted
---

# ADR 0035: Chat Engagement Shows as Typing

## Context

A per-Agent activity strip told people an Agent was busy but never in which conversation. Exact
visibility receipts now name the messages a run was shown, so the chat target is known. The end
needs the Agent's word, because a post is a tool call in the middle of a turn
([ADR 0014](0014-cli-is-the-agents-only-output-channel.md)) and "checking now" is not an answer.

## Decision

- **Engagement.** Agent A's run R engages chat C while R is accepted and unsettled and R holds
  exact visibility of at least one human message in C newer than A's latest answer in C. An
  answer is any message A wrote in another run, or R's own `--done` send. Agent-authored messages
  never engage. This applies in every chat kind and deliberately over-shows rather than narrowing
  to mentions.
- **Durable truth, volatile events.** `chat.engagements` derives engagement from durable state, so
  load, reload, and reconnect agree. `chat.engagement.started` fires after the write that grants
  visibility. `chat.engagement.ended` carries `sent`, `settled`, or `interrupted`. Both are
  delivered through `chat.onEngagement` and never persisted. There is no polling and no timer.
- **Only `--done` ends engagement early.** `haus message send --done` marks the message that
  completes the reply in that chat (`chat_messages.completes_reply`). A send without it ends
  nothing. Turn settlement ends every chat the run engaged. The flag fails safe: forgetting it
  leaves the chat typing until turn end, never silent while the Agent works.
- **No suppression.** No judgment of a message's content keeps a run that read it from engaging.
  Visible work that ends in silence is honest; invisible work reads as a broken app.
- **Presentation.** A typing strip above the composer shows engaged Agents as avatars and a
  three-dot pulse with no visible verb, because engagement spans tool work. Its height is always
  reserved. Faces launch from the dots for mapped activity kinds (🤔 when the engagement first
  appears, 😊 on a `--done` reply, 👀 when the run settles having written nothing in the chat, and
  a failure face). Faces are throttled and never cached. Reasoning stays out of Activity; thoughts
  are [ADR 0036](0036-agent-thoughts-surface-as-condensed-phrases.md).

## Consequences

- A wake that reads several chats types in all of them until it answers each with `--done` or
  settles, including chats it stays silent in.
- The App holds a `sent` Agent's dots until the reply is in the cached transcript, at most two
  seconds, so the strip never empties before the reply renders.
- A missed event costs at most a stale strip until the next resubscribe.
- Rejected: typing only for mentions (false quiet), ending on any send (an acknowledgment cleared
  the strip mid-work), a `--continuing` flag (fails toward invisible work), explicit start and done
  commands (extra round trips), and timeouts (guessing at what the Server can observe).
