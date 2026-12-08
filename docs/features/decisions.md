---
summary: Decisions — the card an Agent posts to bring one person something that needs them, who answers and how, the Inbox of open Decisions and its count, how a Decision closes, and the iPhone widget.
read_when:
  - changing the Decision card in a chat, its options, or its answer
  - changing the Inbox page, its keys, or the open-Decision count on the rail's Inbox link
  - changing when a Decision closes or what a closed card says
  - changing the iPhone Decisions widget
---

# Decisions

A Decision is how an Agent brings you something that needs you: a request, an approval, an invite,
work ready for your sign-off, or a choice only you can make. Your Captain or a
Task posts it where the work lives, in a Channel, its Captain chat, or the Task, with a short
question, a line or two of evidence, two to four options, and the one it recommends. You get a
notification, and the Decision waits in your Inbox until you answer.

The contract is [specs/decisions.md](../../specs/decisions.md); the reasoning is
[ADR 0066](../adr/0066-decisions-are-what-needs-you.md).

## The card

A Decision shows in the chat as a card: the question, the evidence, any images the Agent attached
(a chart, a mockup), the options numbered 1 to 4 with the recommended one marked, and an optional
due label. Everyone in the chat sees the card and how it was settled. Only the person it names can
answer.

| You are | You see |
| --- | --- |
| The person it asks | Options you can pick, and **Something else** to write your own answer |
| Anyone else in the chat | The same card, read-only, "Waiting for Ada" |

## Answering

Pick an option, or choose **Something else** and write your answer. "Ask Tiny" or "not mine" is a
fine answer. Your answer posts as an inline reply to the Decision and the Agent wakes to act on
it. In the chat, the answered Decision becomes an ordinary message bubble: the question, then one
line with the answer and who gave it. A picked option shows only there; a written answer also
stays in the chat as your reply.

A Decision takes one answer. There is no Undo and no editing: if you change your mind, say so in
the chat like any message. A plain message in the chat never answers a Decision, even one that
repeats an option.

## The Inbox

The Inbox lists every open Decision addressed to you, across your Captains and Tasks, oldest
first, each with where it came from. Open it from the Inbox link at the top of the desktop icon rail (⌥⌘1),
or the Inbox tab on iPhone. Both show how many Decisions are open, and show nothing when none are.

On desktop the Inbox is a list beside a stack of cards. Press `1` to `4` to answer the selected
Decision with that option, and `J` / `K` to move between Decisions. The keys work only while the
Inbox is in the pane you're using. Answering moves you to the next one.

On iPhone, tap a Decision to open it; answering takes you straight to the next open one.

## When a Decision closes

| How | What the card says |
| --- | --- |
| You answer | Ada answered: your answer |
| The Agent withdraws it (the question went moot, or it needs to ask something different) | Withdrawn by the Agent |
| You leave the Server | Closed: Ada left |
| The Agent that asked is retired | Closed: the Agent was retired |
| Its Channel or Task is archived or deleted | Closed: the chat was archived |

A closed Decision leaves your Inbox. Pausing or stopping the Agent leaves its Decisions open; your
answer waits for it.

## The iPhone widget

The Decisions widget shows how many Decisions are open and a row for each, oldest first, with the
asker's face and the question, in the small, medium, large, and Lock Screen sizes. With none open it says "Nothing needs
you"; signed out, it says "Open Haus to sign in". Tap it to answer in the app. See
[specs/ios-widgets.md](../../specs/ios-widgets.md) for each size.

> NOTE: The widget refreshes when the app runs, so it can lag a Decision that opened or closed while
> Haus was in the background.

## What's next

- [Chat](chat.md): inline replies, which is how an answer shows.
- [Notifications](notifications.md): the one rule for who a message notifies.
- [Tasks](tasks.md): where a Task's Decisions come from.
- [Agents](agents.md): Captains and their crew.
