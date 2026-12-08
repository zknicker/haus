---
summary: A Captain or Task brings one named person each thing that needs them by writing a Decision, a message body with a question, short evidence, optional media, and two to four options with one recommended. Only that person answers, one and done. The Inbox lists each person's open Decisions in arrival order. Notifications and the badge reuse read state; there is no Needs you anywhere.
read_when:
  - adding or changing Decisions, the decision message body, its options, or answers
  - changing how an Agent asks a person for a decision, approval, or choice
  - reviving a Needs you section, an attention tier, or an inbox above unread
  - changing the iPhone widget, its snapshot, or what it shows
status: accepted
---

# ADR 0066: Decisions Are What Needs You

## Context

Earlier attempts at "what is waiting on me" inferred attention from unanswered addressing: every
Agent DM raised a row, reading did not clear it, and Done became a chore
([ADR 0038](0038-inbox-is-unread-not-attention.md)). A needs-you flag had no shape for what the
person does with it. Dream's decision inbox has the shape that works: each item is a decision the
agent wrote, with numbered options and one recommended, and answering closes it.

## Decision

1. **A Decision is a message body addressed to one person.** A Captain or Task writes it through
   the `haus` CLI in the conversation where the work lives (a channel, a Captain chat, or a Task)
   and names exactly one human member who can read it. It carries a question, short evidence, at
   most one media block, two to four one-line options with one recommended, and an optional due
   label. The transcript is the record.
2. **Only the addressee answers, one and done.** Everyone sees the card and its outcome. Only the
   addressee picks an option or writes a free answer. "Not mine" is a free answer; there is no
   skip. The answer posts as a structured reply that wakes the asker and closes the Decision. A
   plain chat message never closes it. Decisions are never edited, and there is no Undo or remind.
   An asker that needs more withdraws and writes a new one.
3. **The Inbox lists open Decisions** addressed to the person across Captains and Tasks, in
   arrival order, each with its source. Its link carries the open count as a badge, the one
   Decision-specific count in chrome.
4. **Read state does the rest.** The addressee is written as a mention, so
   `messageNotificationReason` and the unread badge need no new case. Tasks, chats, and channels
   track only read and unread.
5. **A Decision closes on its own** when the addressee leaves the Server, the asker is retired, or
   the source is deleted or archived.
6. **The iPhone widget** shows the open count and one row per open Decision. Answering happens in
   the app.
7. **A Decision is how an Agent brings a person what needs them:** requests, approvals, invites,
   work ready for sign-off, and choices only that person can make, each prepared to act on with
   the Agent's suggested action among the options. What the Agent can settle itself it does, and
   updates stay ordinary messages. The prompt carries this; there is no Server cap.

## Consequences

- The eval must prove recall (a real fork becomes a Decision, not a mention) and precision (a
  routine ask writes none), so the Inbox does not flood.
- The widget needs a Server-sent push when a Decision opens or closes to stay trusted.
- The Home Screen no longer shows running Tasks. Live Activities are the follow-up.
- [Decisions](../../specs/decisions.md) is the contract.
