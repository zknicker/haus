---
summary: The iPhone app contract. The tab shell and router, push and link routing, the Server lifecycle, transcripts and Decision cards, the Inbox, turn details by role, read-only pull requests, and iPhone Duo layout rules.
read_when:
  - changing navigation, tabs, routes, deep links, or push routing in apps/ios-swift
  - changing the iPhone Inbox, the Decision screen, or how a Decision shows in a transcript
  - changing how the iPhone app switches Servers or restores at launch
  - changing how the iPhone lists, starts, opens, archives, or messages Tasks, or opens a Captain chat
  - changing iPhone transcript layout, live work, turn details, the Work view, or pull requests
  - laying out iPhone screens for iPhone Duo
---

# iPhone app

The iPhone app (`apps/ios-swift`) is a native SwiftUI client of Haus Server. The Server owns
canonical state; the app caches it, shows it, and keeps optimistic sends local.

## Platform

iOS 26 minimum, built with the iOS 27.1 SDK for iPhone Duo. Chrome is stock (`TabView`,
`NavigationStack`, toolbars, detent sheets, Liquid Glass). Type is Inter. The composer and its
attachment portal are custom by design.

## Shell

The root is a `TabView` with the tabs in `HausTab` (`Sources/HausAppModel/Router/HausRoute.swift`):
Home, Inbox, Tasks, Drive, Activity, Search. The tab bar is icon-only and minimizes on scroll.
Settings open as a sheet from the viewer's avatar on Home.

- The Inbox tab badges the open Decision count (`decision.listOpen`), hidden at zero.
- The "Ask anything" accessory starts a Task (`task.start`) with a chosen Project, Machine (the
  Project default first), and model. A retried send reuses the draft's request id.
- Chat routes (`HausRoute.isChat`) hide the tab bar and accessory; the composer owns the bottom edge.
- Home holds Captain tiles (working badge, unread dot, long-press for profile and automations),
  Recent (unread Chats, followed Task chats with unread, newest DMs, joined Captain chats), active
  Tasks, and Projects. New Captain is for Owners and Admins.
- Tasks ([ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)) uses the
  web Tasks page's filters and activity words. A message in a Task chat steers by default, and a
  message to an archived Task unarchives it. A Task with no chat opens read-only.
- Issues have no iPhone screen. An Issue push opens Home on its Server.

## Router

One `@Observable` router owns the selected tab, one route stack per tab, and at most one sheet.
Every open goes through `router.open(_:)`: taps, references, search, deep links, and pushes. No
view holds its own navigation state.

Routes are `HausRoute`. `homeTab` names where an outside open lands; nil opens in the current tab.

- A route opened inside a tab pushes onto that tab's stack.
- A route opened from outside (push, link) selects its tab and replaces that stack with the route
  over the tab's root.
- `captain` resolves through `chat.list` (`kind: captain`). Before the list holds it, the first
  send names the Captain (`targetKind: captain`).
- `messageId` reveals and highlights a message.
- The router has one sheet. Any open closes it.

### Push and link routing

| Payload (`packages/haus-api/src/push.ts`) | Opens |
| --- | --- |
| message that is an open Decision the Inbox holds | `decision` |
| message in a channel, DM, or Captain chat, `taskId` null | `channel`, `dm`, or `captain` at the message |
| message with `taskId` | `task` at the message |
| `issue_assignment`, `issue_comment` | Home at its root |

`haus://servers/<serverId>/tasks[/<taskId>]` and `…/decisions[/<decisionId>]` links (`HausLink`,
from the [Decisions widget](ios-widgets.md)) share the push rules:

- A payload for another Server switches Servers first. A Server the person left drops the tap with
  a notice.
- A cold-launch tap queues until the router mounts and runs once. It is consumed only once routing
  succeeds.
- A Decision push is an ordinary mention. The app reads `decision.listOpen` if needed and matches
  the message id; an unmatched Decision opens its conversation at the card.
- Foreground pushes are suppressed only for the chats on screen.

## Server lifecycle

- The app persists `activeServerID` and never derives it from list order.
- Launch snapshots are keyed by Server. A cold launch paints only the active Server's.
- Switching Servers stops that Server's streams, ignores late responses, loads the new snapshot and
  streams, and resets every tab to its root.
- Membership loss clears the Server's snapshot and drafts, switches away, and says why.
- Sign-out clears every Server's snapshot, drafts, staged attachments, and the widget snapshot.
- Drafts and staged attachments are keyed by Server and destination (a Chat id, or a Task id before
  its chat is known).
- Only chats on screen may mark read or suppress pushes: the selected tab's top route, and in Task
  mode the conversation beside the Task. Mounted chats in other tabs never do.

## Places and transcripts

- Transcripts are prose only ([chat timeline](chat-timeline.md)): no work groups, working rows,
  or placeholders.
- Captain and Task chats use the assistant layout: the person's messages are right-aligned
  bubbles, the agent's replies full-width prose. Channels use roster rows.
- A `[title](task://id)` link is a Task chip. A Task under the message it started from shows a
  preview card.
- A `decision` body ([ADR 0066](../docs/adr/0066-decisions-are-what-needs-you.md)) draws as a card.
  Only the addressee's options are buttons: an option answers at once (`decision.answer`);
  "Something else" opens `decision` for a written answer. A resolved Decision becomes an ordinary
  bubble with its outcome line.
- A `decision-reply` for a picked option is hidden (the Decision shows it). A written answer stays
  as an inline reply naming the Decision.
- A Reminder or Trigger cause is a badge on the Agent's avatar.
- Any body kind this build cannot read or decode renders as the message's text.

## Inbox

The open Decisions addressed to the person (`decision.listOpen`), oldest first. One and done: no
skip, remind, or Undo.

- Answering removes the Decision at once and moves to the next open one, or back to the list. A
  failed answer keeps the screen and says "Not sent". A Decision closed meanwhile says so.
- `decision.onChanged` refetches; the event patches nothing. A stream start reconciles the list.

## Live work and turn details

- Live work shows in the chat header: dots and the thought pill. Stop is on the Captain
  (`agent.stop`), not the composer.
- The turn details sheet shows everyone live steps (`agent.activeActivity`, `agent.onActivity`,
  reconciled by run id) and settled turns (`agent.turns`). Owners and Admins also get outlines and
  the journal, subscribed only while the sheet is open ([agent activity](agent-activity.md#access)).

## Work view and pull requests

- A place with open pull requests shows a Work pill that opens `work(place)`: the place's pull
  requests and Files. A place's pull requests are its Tasks' readings (`task.get`).
- Pull requests are read-only. Haus never acts on one.

## Models

The Model sheet opens from a Captain chat's header menu, not the composer, because it sets the
Captain's model everywhere (`agent.configure`, which rotates the session). It is read-only for
Members.

## Loading and empty states

Blank while loading; cached data during refresh and reconnect; an empty state only after a read
returns truly empty; no skeletons. A fresh Server offers every role its next steps.

## iPhone Duo

Per Apple's [Designing for iPhone Duo](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo).
[The Duo layout plan](../docs/plans/ios-duo-layout.md) builds it. Rules:

- Layout follows size classes and the system's bar placement, never orientation or screen bounds.
- Wherever the system lays bars out vertically, stock bars sit in the trailing rail. At regular
  width the stock bars are used in every orientation. `HausBottomChrome` is drawn only on compact
  displays with horizontal bars. Nothing Haus draws spans more than one pane.
- At regular width every tab splits into a list column and a detail column. The bottom of the
  tab's stack is the detail selection and the rest stacks over it. Folding never rewrites a stack.
  A conversation opened in a split tab replaces the selection; anything else stacks.
- At regular width, compose opens a New Task screen in the detail column instead of the sheet. It
  shares the sheet's draft.
- The list column snaps to full width, a 76 pt rail, or hidden.
- Task mode: a Task opened from its card beside its conversation becomes a side pane, split at the
  fold (beside where the fold runs top to bottom, below where it runs across). The conversation's
  composer gets a target chip that sends to the Task as steer; the chip and an inline reply never
  share the composer. The Task pane has no composer and no Stop.
- Half-open, no control comes within 28 pt of the fold. Custom chrome uses `ReservedRegion`.
- Closing the Duo with a Task open shows the Task on the outer display; Back returns to the
  conversation.
- Pose changes keep the selection, drafts and their targets, scroll anchors, focused composer, and
  open sheet.
