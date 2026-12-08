---
summary: Haus has two kinds of place. Channels, Captain chats, and DMs hold conversation; Tasks hold work. There are no Threads; side conversation is inline replies. A Task is a place with its own agent that pull requests and reminders report to, unread only for its followers.
read_when:
  - deciding where an Agent posts work, progress, or an outcome
  - changing Task places, origin Messages, followers, Task unread, or the Tasks page
  - attaching pull requests to a Task, or changing what wakes a Task
  - proposing Threads, work threads, or any third kind of place
  - changing the Agent prompt's placement text
status: accepted
---

# ADR 0053: Channels and Tasks Are the Only Places

## Context

Threads, linked cloud work records, and board Tasks each tried to be the home of a piece of work.
Agents had about a dozen placement rules in prose, and humans hunted across all three for an
outcome. In production an Agent launched work from a Thread, said it would report there, and
reported at the channel root 31 minutes later, because a reminder fire must be answered
top-level. The rules were followed and still sent the answer to the wrong place.

## Decision

1. **Two kinds of place.** Channels, Captain chats, and DMs hold conversation. Tasks hold work.
   There are no Threads. A side conversation stays in its channel as inline replies
   ([ADR 0029](0029-inline-replies-preserve-conversation.md)).
2. **A Task is a place with its own agent:** one fresh session, a Machine, and a model, active or
   archived ([ADR 0062](0062-tasks-are-agent-sessions-issues-are-the-backlog.md)). Backlog fields
   (state, priority, labels, assignee, key) belong to Issues.
3. **Starting a Task.** A person starts one from Home or a Project, or a Captain starts one as crew
   when its reply will not finish the work. An origin Message is optional. When there is one, the
   Task shows "started from" and the channel previews the Task's recent conversation under that
   Message. Tasks never start Tasks.
4. **Work reports to its Task.** Pull requests attach to the Task that opened them. A pull request
   change, including one after the run settled, wakes the Task. A one-time reminder can anchor on
   a Task. Recurring reminders anchor on a channel.
5. **A Task is unread only for its followers:** the origin Message's author, anyone mentioned in
   it, anyone who posted in the Task, and whoever started it. Anyone can follow or unfollow. For
   everyone else a Task is a quiet row.
6. **Lists.** The sidebar lists active Tasks the reader follows. The Tasks page lists My, All, and
   Archived.
7. **The Task page** has conversation on the left and attached-work cards in a right-hand panel.
8. **A Task ends when someone archives it.** A message to an archived Task unarchives and wakes
   it. A merged pull request never archives it. Archiving cancels its pending reminders.
9. **The prompt teaches places by what people see,** not with an if/else ladder.

## Consequences

- Every Thread was migrated into inline replies on its anchor Message, and all Thread code is
  deleted. No history-only Thread surface remains.
- The claim stays the Agent-only lock on a Message
  ([ADR 0051](0051-claims-are-the-lock.md)). A Task does not mark ownership.
- Rejected: better placement rules for Threads (the rules were the problem), a temporary work
  channel beside Tasks (that is what a Task is), parent and child Tasks, and an attention tier
  ([ADR 0038](0038-inbox-is-unread-not-attention.md)).
