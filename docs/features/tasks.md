---
summary: Tasks in the App — a Task as a place an Agent starts from a message, named by a short id, active or archived; its page with its chat and the Task panel, the Channel preview under its origin message, the sidebar's active Tasks, the Tasks page grouped by activity, and following.
read_when:
  - changing the Task page, its started-from element, its header, its composer, the Task delivery setting, or its panel
  - changing how a Task transcript collapses its agent's work between messages, or the Task composer's Stop button
  - changing how a Task opens as a tab beside its Captain chat
  - changing the Channel's Task previews under an origin message
  - changing the sidebar's Task rows or order, or the Tasks page, its groups and its filter
  - changing how the command menu finds Tasks, or the Task shortcuts
  - changing how a person follows, unfollows, or sees a Task as unread
  - archiving or unarchiving a Task in the App
---

# Tasks

A Task is a conversation where an Agent works. The sidebar lists active conversations.
Work tracks outcomes as [Issues](issues.md). A Task needs no Issue, and an Issue can
have several Tasks. A bare Issue code in chat opens the Issue when it exists. Reactions
share the chat column with the Task link, even when the bubble holds just one word.
The row reserves room for the reactions to spread out on hover. If the column is too
narrow, the reactions wrap below the link, leaving the branch attached to the message.

[ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) is the decision and
[specs/tasks.md](../../specs/tasks.md) the rules the Server enforces. This page is what a person
sees. Haus has two kinds of place: Channels and DMs for conversation, and Tasks for work. A claim
is a different thing: an Agent's lock on a message ([Claims](claims.md)).

## Where a Task comes from

Start from Home or ask a Captain. For example, “Fix duplicate order imports. Parallelize
the importer change and the retry tests.” A branching list under the request shows each
subtask’s title and activity. Hover or focus a row for the model and latest worker reply.
Open one to see its brief and steer just that worker.
Long assignments preview the opening paragraph or, for a long block of text, its first sentence.
**Full brief** expands the original Markdown in place. Use **Back to parent task** to return to the handoff, including after a reload. The breadcrumb
and **Started by** in the Task panel also open the parent.

Home takes pasted, dropped and picked images and files, and the Task's first message carries
them. A file alone is enough; the Task is then titled after it. Home remembers the repo and
branch you last picked for each Project on this device, and keeps an unsent prompt while you look
at other pages ([Home](capy-shell.md)). When a Task you start there finishes or fails a turn, you
are [notified](notifications.md).

The parent receives results and failures. Stop halts work throughout the branch. Archive
closes the branch. Restoring the parent leaves its children archived until individually resumed.

A Task is named by a short id, eight lowercase letters and digits like `k3mq7xta`. It has a
title, a description, and no state, priority, due date, labels, or assignee; those belong to an
Issue. A Task is active or archived. Archiving it cancels its pending reminders; a merged pull request
never does. Unarchiving it makes it active again.

## Completing work

**Complete and archive** is available for idle Tasks in the menu and Task panel.
When the Task has one open assignment, the action names the Issue it will mark Done.
If several Issues are assigned, finish them individually in Work. Archive alone hands
open assignments back to the starter. A follow-up restores the Task and keeps its history.

Marking the last assigned Issue Done as a person or the Task's Captain can also archive
the Task. For a Task without Issues, Haus can archive it when its Captain sends the final
answer to the original request during the turn that received the crew's result.
[Completion rules](../../specs/tasks.md#archive) describe when work stays active.

## In the Channel

In Channels and Captain chats, Tasks branch directly from their origin message. On hover, the timestamp sits with message actions above the bubble, clear of the Task link and reactions. Each link
shows the activity mark, title and an unread dot for new replies. Hover or focus it for the
Task id, status, model badge and latest worker reply among recent messages. Press to open it.

## The Task page

`/tasks/k3mq7xta`. The page is the Task's chat with the Task panel beside it
([specs/agent-panel.md](../../specs/agent-panel.md#task-panel)). Where the Task came from is one
row in the panel's Details, **Started by**: the origin message's author and its place ("Zach ·
#product", "DM", "Blippy’s Captain chat"), and pressing it opens that message in its chat. A Task
with no origin message (filed, or its chat was deleted) names only whoever created it. The
conversation works like a Channel:
messages, mentions, unread, and a composer that sits flush like a Channel's, with nothing under
it. It has no reactions, inline replies, or hover action pill and time; a message's context menu
still copies it. What a message does to a working Task is a setting, **When a Task is working, new messages**
(Settings → Preferences, per device): **Steer** (the default) reaches the Task at its next step,
**Interrupt** stops the current turn and starts with the message, **Queue** sends it after the
current turn finishes. Every Task composer sends with it. While the Task's agent is working, an
empty composer's send button is a **Stop** button, as in Claude Code and Capy: it stops the
current turn (`agent.stop`), the turn settles as stopped, and the button returns to send.
Typing a message turns it back into send, so a person can still steer. Anyone who may send to an
active Task may stop or start its agent; resetting an agent stays an Owner or Admin action.

The agent's messages always show in full. The work between them collapses the way the Claude
Code app does it: each stretch of tool calls and reasoning before a message is one muted row
with a chevron, and its sentence is its status, with no leading mark: "Worked for 38s · thought
for 5s, read 3 files, ran 2 commands", "Stopped after 8s · …", or "Failed after 2m · …". It is
HeroUI's `Reasoning` with its `status` and `duration`. Pressing it lists the steps as quiet
rows, each led by its kind's icon on the list's mark (with its status), then its label, a muted
detail, and its duration; each step still opens to its command and output or its diff. While the
agent works, the newest stretch is the same single row with the step running now in shimmering
text ("Running bun test…", the command itself even inside a run of commands) and the counts of
what has finished so far; it can be opened while it runs. A step that failed while the run went on
shows only in the opened list, in its error state. A failed run adds a neutral `Alert` under its
row, apart from the agent's replies: a missing model connection reads "GPT-5.6 Sol can't reply ·
It needs a ChatGPT connection on Zach's MacBook Pro." with **Connect ChatGPT** (Settings →
Models), and any other failure says what happened and the step it stopped at. A provider's raw error
reads as its own message ("Overloaded"), and **Show** opens the full text inside the Alert; an error
with nothing more to read has **Show** open the step instead. A run that failed before any step shows
only the Alert. A finished row wraps rather than cutting its sentence. A stretch is cut at each agent message by time: message times are
Server time and step times Machine time, so a large clock skew can move a step across a message.
Captain and Project chats never show this work.

The header band holds the trail (Tasks › title), Follow, and the Task menu: **Rename**, **Copy reference** (a Markdown link to
the Task, which is what a message references), **Copy task id** (the short id), and **Archive** or
**Restore**. On desktop the tab carries the Task's title (its short id while the title loads,
and in the tab's tooltip). A child also keeps the parent in its header trail.
Follow and the menu sit in the page header row
at the top of the Task, and the panel toggle ends the tab row. The Task's activity (Working,
Waiting, Idle, or Failed, or Archived) is the panel's Details → Status, not a header chip.

The panel's Overview lists the linked Issue (code, title, state), the Task's pull requests with
their state and checks, its Details (status, Machine and model, as plain text in one value column), any reminder an Agent set on it
("checks back at 7:35"), Archive or Restore, and how full its agent's context is: the total
against the point where it compacts, then what fills it. Context shows once the agent has finished
a turn. The panel opens the first time, toggles from its header or with ⌘., and remembers its state per Task.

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
shows its Task's activity, and its open or draft pull request with the lines added and removed. Command-, Shift- or middle-click, and every other surface, still open
the Task page.

## Sidebar

The sidebar lists active Tasks. Archive removes a Task immediately. Preferences → Chat
lets each reader hide idle Tasks locally after 1, 3 (default), 7, 14 or 30 days, or never.
The App checks hourly and on updates. Unread messages, open Decisions for that reader,
and known open or draft pull requests keep an idle Task visible. Hidden Tasks remain available through
Find tasks and reappear on activity. Hiding leaves the session, reminders and Issues alone. Tasks [ready to review](#finding-a-task) come first, then the newest. Titles start at the left edge. Active subtasks appear under their parent, expanded
by default. If the parent is archived, its active children move to the top level.
Use the cyan route button to fold or expand a branch. A folded branch shows the unread total
across the parent and its hidden descendants. With no unread messages it shows a working
face if any of them are working, otherwise the route and a count of hidden Tasks.

An unread count replaces the 16px working face until read. Other activity states stay in the
Task hover card and the Tasks page. Hover a leaf row for Archive and the menu, or right-click
any title for the same menu ([Capy shell](capy-shell.md)).

## Finding a Task

The command menu (⌘K) finds Tasks by title. Before you type it lists five active Tasks, the ones
you follow first and then the most recently active. Typing matches every word of a title in any
order, and adds archived Tasks in their own group under the active ones. Each row shows the
activity mark and how long ago the Task was last active or archived.

**Find tasks** in the same menu opens the Tasks page. The view picker beside Filter switches
between active, followed and archived conversations.
Select a row to open the chat or its Issue code to open the linked outcome. Failed checks,
deployment failures and pending reviews appear with the relevant work. Decisions go to Inbox.

Active Tasks group as **Needs attention**, **Ready to review**, **Working**, **Waiting** and
**Idle**. A Task is ready to review when its agent has stopped working and it has an open pull
request that is not a draft. A failed run, failing checks, requested changes or a failed
deployment put it under Needs attention instead. Haus works this out from the pull request each
time; nothing on the Task records it.

### Shortcuts

| Keys | Does |
| --- | --- |
| ⌥⌘N | New task: opens Home with its prompt focused |
| ⌥⌘↓, ⌥⌘↑ | Next or previous Task, in the order the sidebar shows them, wrapping at the ends |

They are Ctrl+Alt off the Mac, work on every page and while you type, and are listed in Settings → Shortcuts. A
folded branch counts as one row. ⌘N stays New window.

## Following and unread

A Task is unread only for its followers: whoever started it, the author of the origin message,
anyone mentioned in it, and anyone who has posted in the Task. Anyone can follow or unfollow a
Task by hand; following puts a Task in Following, and unfollowing takes it out. An unread Task shows its unread state on a follower's sidebar row the way an unread
Channel does, and counts toward the desktop dock badge. For everyone else a Task is a quiet
sidebar row.

## iPhone

iPhone opens a Task as a chat with a small attached-work header, and Channels show the Task
previews. Its Tasks tab lists My tasks, All tasks, and Archived, grouped by activity.

The **My Tasks** widget puts My tasks on the iPhone Home Screen and Lock Screen: one line per
Task with its Captain's face, the ones that need you first, and a tap opens the Task. It shows
what the app last saw, so it catches up when Haus next runs
([iPhone widgets](../../specs/ios-widgets.md)).
