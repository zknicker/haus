---
summary: Tasks in the App. A Task as a place for one piece of work, named by a short id, active or archived; the Task page and panel, the Channel preview under its origin message, Task tabs beside a Captain chat, the sidebar's active Tasks, the Tasks page, following, and the iPhone widget.
read_when:
  - changing the Task page, its Started by row, its composer, the Task messages setting, or its panel
  - changing how a Task opens as a tab beside its Captain chat
  - changing the Channel's Task previews under an origin message
  - changing the sidebar's Task rows or the Tasks page and its filter
  - changing how a person follows, unfollows, or sees a Task as unread
  - archiving or unarchiving a Task in the App
---

# Tasks

A Task is a place for one piece of work: a fresh agent session with its own chat
([ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md),
[Tasks](../../specs/tasks.md)). Channels and DMs hold conversation. A claim is a different thing,
an Agent's lock on a message ([Claims](claims.md)), and waiting work is an [Issue](issues.md).

## Where a Task comes from

A Captain starts a crew Task for substantial work, from a message
([Agent conversation behavior](agent-conversation-behavior.md#start-a-crew-task-only-for-substantial-work)).
A person starts one from Home's composer in a Project. One message can carry several Tasks.

A Task is named by a short id like `k3mq7xta` (`taskShortIdSchema`). It has a title and a
description, and no state, priority, due date, labels, or assignee; those belong to an Issue. A
Task is active or archived. Archiving cancels its pending reminders and hands its open Issues back
to the Captain.

## In the Channel

Under the message it started from, each Task shows a preview shaped like a reply preview: its title
and newest messages. Its messages carry the Task's model as their name. Pressing the preview opens
the Task.

## The Task page

`/tasks/<shortId>` is the Task's chat with the Task panel beside it
([Task panel](../../specs/agent-panel.md#task-panel)). The conversation works like a Channel. The
Settings → Preferences row **Task messages** decides what a message does to a working Task:
**Steer** (the default) reaches it at its next step, **Interrupt** stops the current turn, and
**Queue** waits for the turn to end.

- The panel's Overview lists the linked Issues, the Task's pull requests with their checks, its
  Details (Status, Machine, and model), any reminder set on it, and Archive or Restore. Status is
  Working, Waiting, Idle, Failed, or Archived. It toggles with ⌘.
- **Started by** names the origin message's author and place and opens that message.
- The Task menu has **Rename**, **Copy reference** (a `task://` Markdown link), **Copy task id**,
  and **Archive** or **Restore**. On desktop the tab carries the title.
- An address that no longer resolves says **Task not found**.

## Beside its Captain

Inside a Captain chat, pressing a Task opens it as a tab in the chat column, beside a tab named for
the Captain, as Capy opens crew threads. The tab row shows only while a Task tab is open, and the
right panel stays the Captain's. Open tabs are remembered per Captain on this device, and a tab
closes once its Task is archived. A modified click, and every other surface, opens the Task page.

## Sidebar and the Tasks page

The sidebar lists every active Task on the Server and drops a Task once it is archived.

The Tasks page has three tabs: **My tasks** (Tasks you follow), **All tasks**, and **Archived**,
newest first. The tab lives in the URL. My tasks and All tasks group rows by activity in the order
Working, Waiting, Idle, Failed. Waiting means a turn is due on an offline Machine; a Task that
asked a person reads Idle. A row shows who started it, its Issue code or short id, the title, its
Project and model, its Machine when the list spans several, and its age. The Filter menu narrows
by Captain, Machine, Model, and Status. Nothing paints until the list answers.

## Following and unread

A Task is unread only for its followers: whoever started it, the origin message's author, anyone
mentioned in it, and anyone who posted in it. Anyone can follow or unfollow by hand. An unread
Task marks the follower's sidebar row and counts toward the desktop dock badge. For everyone else
it is a quiet row.

## iPhone

The iPhone opens a Task as a chat with a small attached-work header, and Channels show Task
previews. Its Tasks tab lists My tasks, All tasks, and Archived. The **My Tasks** widget shows
followed Tasks on the Home Screen and Lock Screen, the ones that need you first, as of the app's
last run ([iPhone widgets](../../specs/ios-widgets.md)).
