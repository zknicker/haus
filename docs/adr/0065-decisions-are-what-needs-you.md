---
status: proposed
summary: Proposed. A Captain asks a person to decide something by writing a Decision, a typed message body in the conversation with a question, short evidence, optional media, and two to four options with one recommended. Decisions is a per-person queue of open Decisions across Captains and Tasks, with Needs you, In progress, and Closed, answered in a list-and-detail split on desktop and iPhone; answering is a structured reply that wakes the asker, and skipping asks why. The iPhone widget summarizes the queue in the shipped My Tasks style and replaces the My Tasks widget. It brings back a needs-you tier in a stricter form than the one ADR 0038 removed, supersedes ADR 0063's needs-you flag, and amends ADR 0037 and ADR 0038. Proposed 2026-12-01; prototypes only.
read_when:
  - adding or changing Decisions, the decision message body, its options, answers, or skips
  - changing how an Agent asks a person for a decision, approval, or choice
  - reviving a Needs you section, an attention tier, or an inbox above unread
  - changing the iPhone widget, its snapshot, or what it shows
  - comparing Haus with decision-inbox products such as Dream
---

# ADR 0065: Decisions Are What Needs You

## Status

Proposed 2026-12-01. Prototypes exist behind Debug and DEV gates on
`claude/ios-widget-haus-improvements-2ba0b2`; nothing reaches the Server or an Agent yet.

- Desktop: `apps/website/src/features/decisions-preview/`, at `/s/dev/decisions`.
- iPhone: `apps/ios-swift/Sources/HausUI/Decisions/` (launch with `HAUS_DECISIONS_FIXTURE=1`) and
  the Decisions widget in `HausWidgets`, fed by the `HAUS_WIDGET_FIXTURE=1` fixture.

## Context

The iPhone widget showed My Tasks: the active Tasks the person follows. Since ADR 0062 a Task is a
short agent session that starts, works, and archives, so the widget mostly listed work that was
about to disappear. It answered "what is running", not "what is waiting on me".

Two earlier attempts at "what is waiting on me" failed. ADR 0037's Asks and Needs you inferred
attention from unanswered addressing: every Agent DM message raised a row, reading did not clear
it, a chatty Agent kept a row up permanently, and Done became a chore. ADR 0038 removed the tier and
made the Inbox unread only. ADR 0063 proposed a needs-you flag a Captain raises, without a shape
for what the person does with it.

A Feed of Captain-kept number tiles and posts was explored first (Muse's Feed was the reference).
It was set aside: tiles are business-specific, need script-fed refresh and widget push to stay
true, and a person who wants a dashboard can build their own app. Decisions are generic: every
Haus user has them.

Dream (a decision inbox shown in a 2026-11-30 demo) has the shape that fixes what failed before:
each item is a decision the agent wrote, with numbered options and one recommended; answering
closes it and moves to the next; skipping asks "Why didn't this need you?"; items move through
Needs you, In progress, and Closed.

## Decision

1. **A Decision is a message body.** A Captain or Task writes it into the conversation where the
   work lives, through the `haus` CLI. It carries a question, short evidence, at most one media
   block (images or a small chart), two to four options with one recommended, and an optional due
   time. The transcript is the record (ADR 0026), so no separate question record lives beside the
   conversation.
2. **Answering is a structured reply.** Choosing an option, or writing a free reply, posts the
   person's answer as a reply to the Decision and wakes the asker through its inbox like any reply.
   The Decision moves to In progress until the asker's next message in that conversation, then to
   Closed. Undo is available until the asker's turn starts.
3. **Skipping asks why.** Skip closes a Decision without answering and asks "Why didn't this need
   you?". The reason reaches the asker as feedback, so a Captain learns what not to ask.
4. **Decisions is a per-person queue.** It lists every open Decision addressed to the person across
   Captains and Tasks, ranked by due time and the asker's priority, under Needs you, In progress,
   and Closed. It is explicit records only: nothing is inferred from unanswered messages, and
   reading does not clear anything.
5. **Desktop and iPhone answer in a split.** A list beside the selected Decision, on one page:
   J/K move, 1 to 4 answer, R replies, S skips. The iPhone app uses the same split at regular width
   and a pushed detail at compact width.
6. **The widget is a summary.** It shows the count and one row per open Decision (Captain face,
   question, a "Due tonight" chip only when due soon, age) in the shipped My Tasks widget's style,
   with the glassy ghost. Answering happens in the app. It replaces the My Tasks widget.
7. **The prompt caps it.** A routine wake raises nothing. A Captain writes a Decision only when it
   cannot proceed without the person's choice; questions in conversation stay @mentions (ADR 0037).

## Consequences

- Supersedes ADR 0063's needs-you flag and Captain panel Needs you section. Amends ADR 0037: a
  Decision is a question record, but it lives in the conversation as a message body. Amends ADR
  0038: Decisions is a tier above unread, defined only by explicit Decisions, never by inference.
- The notification rule gains one case: a new Decision addressed to a person notifies them.
- The widget needs freshness to be trusted: a Server-sent widget push when a Decision opens or
  closes, and a widget that can read its own snapshot without the app running.
- Each behavior needs an eval before it ships: a routine wake writes no Decision, a real fork
  writes exactly one, and a skip reason changes what the Captain asks next time.
- Removing My Tasks removes the only Home Screen view of running Tasks; Live Activities for a Task
  the person started are the follow-up for that.
- Open: how ranking combines due time and asker priority; whether In progress ends on the asker's
  next message or on its own signal; whether a Project can scope the queue.
