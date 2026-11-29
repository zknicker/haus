---
summary: Tasks in the App — a Task as a place an Agent starts from a message, named by a short id, active or archived; its page with its chat and the Task panel, the Channel preview under its origin message, the sidebar's active Tasks, the flat Tasks page, and following.
read_when:
  - changing the Task page, its started-from element, its header, its composer's delivery modes, or its panel
  - changing how a Task opens as a tab beside its Captain chat
  - changing the Channel's Task previews under an origin message
  - changing the sidebar's Task rows or the Tasks page and its filter
  - changing how a person follows, unfollows, or sees a Task as unread
  - archiving or unarchiving a Task in the App
---

# Tasks

[ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) is the decision and
[specs/tasks.md](../../specs/tasks.md) the rules the Server enforces. This page is what a person
sees. Haus has two kinds of place: Channels and DMs for conversation, and Tasks for work. A claim
is a different thing: an Agent's lock on a message ([Claims](claims.md)).

## Where a Task comes from

An Agent starts a Task when its reply will not finish the work: the work needs more steps or more
time. A person can also start one from Home's composer, in a Project; it wakes
nobody. One message can carry several Tasks.

A Task is named by a short id, eight lowercase letters and digits like `k3mq7xta`. It has a
title, a description, and no state, priority, due date, labels, or assignee; those belong to an
Issue. A Task is active or archived. Archiving it cancels its pending reminders; a merged pull request
never does. Unarchiving it makes it active again.

## In the Channel

Under the message it started from, each Task shows a preview: its title and its newest messages,
shaped like a reply preview. The Task's own agent is on no roster, so its messages carry the
name the Task page gives them, the Task's model. Pressing it opens the Task.

## The Task page

`/tasks/k3mq7xta`. The page is the Task's chat with the Task panel beside it
([specs/agent-panel.md](../../specs/agent-panel.md#task-panel)). The conversation has a "started
from" element at the top that points back at the origin message, and works like a Channel:
messages, mentions, unread, and a composer. The composer steers the Task by default; the select
beside Send interrupts it or queues the message instead, for one send.

The header band holds the trail (Tasks › title), the Task's activity (Working, Waiting, Idle,
Failed, or Needs you), Follow, and the Task menu: **Rename**, **Copy reference** (a Markdown link to
the Task, which is what a message references), and **Archive** or **Restore**.

The panel's Overview lists the linked Issue (code, title, state), the Task's pull requests with
their state and checks, its Details (status, Machine and model), any reminder an Agent set on it
("checks back at 7:35"), and Archive or Restore. It opens
the first time, toggles from its header or with ⌘., and remembers its state per Task.

A Task from before Tasks were places has no conversation and reads as history. An address that no
longer resolves says **Task not found**.

## Beside its Captain

Inside a Captain chat, pressing a Task (its preview, a Task chip, or a row in the Captain panel's
Overview → Crew) opens it as a tab in the chat column, beside a tab named for the Captain, as Capy
opens crew threads. The tab row shows only while a Task tab is open, and the right panel stays the
Captain's. A Task tab shows its activity glyph. Hovering it, or focusing it from the keyboard,
shows its status, Machine and model. The selected Task tab's ••• menu (with Open Task page) and
close button sit at the row's end. Closing the last Task tab returns to the plain Captain chat.
The open tabs are remembered per Captain on this device, and a tab closes itself once its Task is
archived or gone. A link to a Captain chat message switches back to the Captain tab. Each Crew row
shows its Task's activity. Command-, Shift- or middle-click, and every other surface, still open
the Task page.

## Sidebar

The sidebar lists every active Task on the Server. A Task leaves the sidebar as soon as it is
archived.

## The Tasks page

One flat page lists Tasks under three tabs, as Capy's Threads: **My tasks** (the Tasks you
follow: ones you started, wrote in, or were mentioned in), **All tasks**, and **Archived**, newest first. The tab lives in the URL (`?view=`), and
the tabs stay up on an empty tab, so Archived is always one click away. A row shows the title, the
code of each Issue linked to it, its Machine and model, its activity (Working, Waiting, Idle,
Failed, or Needs you), and its age. Needs you is yours alone: a Task waiting on someone else's
answer reads Waiting. A person can archive or unarchive a Task from a row's menu;
Tasks start from Home. "Copy reference" escapes brackets in the title, so `[Bug] Crash` still
pastes as one `task://` link. Nothing paints until the list answers.

## Following and unread

A Task is unread only for its followers: whoever started it, the author of the origin message,
anyone mentioned in it, and anyone who has posted in the Task. Anyone can follow or unfollow a
Task by hand; following puts a Task in My tasks, and unfollowing takes it out. An unread Task shows its unread state on a follower's sidebar row the way an unread
Channel does, and counts toward the desktop dock badge. For everyone else a Task is a quiet
sidebar row.

## iPhone

iPhone opens a Task as a chat with a small attached-work header, and Channels show the Task
previews. Its Tasks tab lists My tasks, All tasks, and Archived, grouped by activity.

The **My Tasks** widget puts My tasks on the iPhone Home Screen and Lock Screen: one line per
Task with its Captain's face, the ones that need you first, and a tap opens the Task. It shows
what the app last saw, so it catches up when Haus next runs
([iPhone widgets](../../specs/ios-widgets.md)).
