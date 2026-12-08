---
status: accepted
summary: Accepted 2026-12-02. A Captain or Task brings one named person each thing that needs them (a request, approval, invite, sign-off, or choice) by writing a Decision, a message body in the conversation with a question, short evidence, optional media, and two to four options with one recommended. Only that person answers, by picking an option or writing a free answer; the answer is a structured reply that wakes the asker and closes the Decision, one and done, with no Undo and no edits. The Inbox lists each person's open Decisions in arrival order with their source, and its link carries their open count. Notifications and the badge reuse read state, and Needs you is removed everywhere, Tasks included. The iPhone widget summarizes open Decisions in the shipped My Tasks style and replaces the My Tasks widget. Supersedes ADR 0063's needs-you flag; amends ADR 0037 and ADR 0038.
read_when:
  - adding or changing Decisions, the decision message body, its options, or answers
  - changing how an Agent asks a person for a decision, approval, or choice
  - reviving a Needs you section, an attention tier, or an inbox above unread
  - changing the iPhone widget, its snapshot, or what it shows
  - comparing Haus with decision-inbox products such as Dream
---

# ADR 0066: Decisions Are What Needs You

## Status

Accepted 2026-12-02 and built on `claude/ios-widget-haus-improvements-2ba0b2`: the Server and
CLI per [the plan](../plans/decisions-server-cli.md), the web App's chat card and Inbox
(`apps/website/src/features/decisions/`, `/s/:slug/inbox`), and the iPhone app. The contract is
[specs/decisions.md](../../specs/decisions.md).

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
closes it and moves to the next.

## Decision

1. **A Decision is a message body addressed to one person.** A Captain or Task writes it into the
   conversation where the work lives, through the `haus` CLI, and names exactly one human Server
   member who can read that conversation; the CLI refuses a Decision without one. It carries a
   question, short evidence, at most one media block (images or a small chart, stored as a Server
   attachment), two to four options with one recommended (each a short one-line label, no description), and an optional due time that is only a
   label. The transcript is the record (ADR 0026). The source is a Channel, a Captain chat, or a
   Task; Agents have no DMs (ADR 0062).
2. **Only the addressee answers, and a Decision is one and done.** Everyone in the conversation
   sees the card and its outcome; only the addressee can choose an option or write a free answer on
   the card. There is no skip: "ask Tiny" or "not mine" is a free answer. The answer posts as a structured reply and wakes the asker like any reply,
   and closes the Decision. A plain chat message never closes it. If the asker needs more, or the
   question went moot, it withdraws the Decision and writes a new one. Decisions are never edited,
   and there is no Undo: a correction is an ordinary message in that chat.
3. **The Inbox lists open Decisions.** It shows every open Decision addressed to the person across
   Captains and Tasks, in the order they arrived, each with its source. There is no per-Project
   Inbox.
4. **Read state does the rest.** A Decision is a message, so it notifies and counts as unread
   through the existing rules: the addressee is written as a mention, so `messageNotificationReason`
   and the unread badge need no new case. There is no Needs you anywhere: Tasks drop `needsYou`, and
   chats, Channels, and Tasks track only read and unread per person.
5. **A Decision closes on its own** when the addressee leaves the Server, the asker is retired, or
   the source is deleted or archived. Pausing or stopping the asker changes nothing; an answer waits
   in its inbox.
6. **Desktop answers on one page; the widget is a summary.** The Inbox is a list beside a stack of
   Decision cards, each with its options as buttons and a reply action. There is no remind: an open Decision
   stays in the Inbox until it is answered. The way into the Inbox carries the count of open
   Decisions as an accent badge, once: the desktop sidebar's Inbox link and the iPhone Home
   screen's Inbox row (amended 2026-12-02; the product owner kept it from the mocks; amended
   2026-12-07: the iPhone Inbox is its own tab, badged with the system tab badge). It is the one
   Decision-specific count in chrome, a number and not an urgency color, and the app icon badge
   stays read state. The iPhone
   widget shows the count and one row per open Decision in the shipped My Tasks widget's style,
   with the glassy ghost, and replaces the My Tasks widget. Answering happens in the app.
7. **A Decision is how an Agent brings a person what needs them.** The Inbox is the person's
   review queue, not a blocked-only list. A Captain or Task going through its work and what arrives
   (requests, approvals, invites, work ready for sign-off, choices only that person can make) brings
   each thing that needs a specific person to them as its own Decision, prepared to act on: the
   situation in a line and the Agent's suggested action among the options. What the Agent can
   settle itself it does, and updates and FYIs stay ordinary messages, so the Inbox holds only what
   needs the person. The prompt carries this; there is no Server cap. (Amended 2026-12-03: first
   written as "only when it cannot proceed without the person's choice"; the product owner
   reframed it after the Glass review-inbox reference.)

## Consequences

- Supersedes ADR 0063's needs-you flag. Amends ADR 0037: a Decision is a question record, but it
  lives in the conversation as a message body addressed like a mention; 0037's header needs the
  matching amendment line. Amends ADR 0038 and `specs/tasks.md`: Needs you is gone from Tasks too.
- ADR 0037 retired `haus ask` because Agents rarely used it and @mentioned people instead. The
  eval must prove recall (a real fork and each item in a triaged batch that needs the person become
  Decisions, not mentions) and precision (a routine ask and a batch the Agent can handle write
  none), so the Inbox does not flood.
- The widget needs freshness to be trusted: a Server-sent widget push when a Decision opens or
  closes, including the closes in rule 5.
- Removing My Tasks removes the only Home Screen view of running Tasks; Live Activities for a Task
  the person started are the follow-up for that.
- Settled 2026-12-01 with the product owner, after a council review (Opus, GPT Sol, Gemini Neon):
  arrival order, one and done, source instead of per-Project Inboxes, one named addressee who alone
  answers, read state instead of Needs you, no Undo, no Server cap, and (2026-12-02) no skip and no remind. Keep it simple is the rule for
  everything this ADR adds.
