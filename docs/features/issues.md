---
summary: Issues in the App — the Issues page with Following, Assigned to me, Created by me, Mentioned and All issues views, Project, assignee and label filters, a list grouped by status and a board by status with drag to move; the Issue page with its property chips, linked Tasks, description, sub-issues, activity and comment box, including opt-in Captain pickup and wait evidence.
read_when:
  - changing the Issues page, its views, filters, list or board
  - changing the Issue page, its property chips, sub-issues, linked Tasks, activity or comment box
  - changing how the App reads or refreshes Issues
---

# Issues

An Issue is something you want accomplished. A Task is a conversation where an Agent
does the work. A backlog Issue can wait without a Task. Several Tasks can contribute to
one Issue, and a quick investigation can stand alone.

Work opens the Issue board at `/s/:slug/issues`. Open **All issues** at the top right
to choose which Issues to show and switch between Board and List. The button shows your
selection and the current layout icon. Turn off **Show completed** in that menu to keep only
Backlog, Todo, In progress and Waiting. Owners and admins can also manage labels here.
Use the funnel to filter results or the top-right **+** (New issue) to add a card. Both layouts share the
same Issues and filters. Cards show the linked Task count beside the Issue code.
Select a card or row to inspect it in a drawer without losing the current filters. The bell in
the drawer or Issue page toggles your subscription. Use the **+** in a column
to create an Issue in that status. Inbox holds decisions. Work shows progress such as a
pending review or a failed deployment.

A known Issue code in chat appears as a tag that opens `/s/:slug/issues/<code>`.
Mentioning a code in a message does not link its Tasks to the Issue.

Starting a Task with `--issue` moves its Issue to In progress. Linking a Task manually leaves status alone.
Marking the last assigned Issue Done can [archive its idle Task](tasks.md#completing-work).
A Task may also link to Issues it does not own. Completing the Task leaves those alone.

## The Issues page

- **Issue view menu**: Following (Issues you subscribe to), Assigned to me, Created by me,
  Mentioned (your `@handle` in the description or a comment), and All issues (default). Following and Mentioned are
  `issue.list`'s `reader` lens; the others are its `assignee` and `creator` filters.
- **Show completed** controls Done and Canceled. Board shows them by default and List hides them.
  An explicit choice travels with the URL (`?closed=hide` or `?closed=show`) across layout changes
  and reloads. A specific Status filter takes precedence until cleared.
- **Filters**: Project and assignee narrow the read. Label, priority and status filter the rows.
  View, filters and layout live in the URL.
- **List**: One collapsible group per visible status (In progress, Waiting, Todo, Backlog, Done, Canceled) with its
  count. A row shows the status, code, title, sub-issue progress ("3/6"), labels, linked Task count, due date,
  priority, assignee and age, and its menu changes the status or copies the code or link.
- **Board**: one HeroUI Pro `Kanban` column per visible status. Waiting and Canceled appear when populated.
  The columns share the pane's width down to a minimum, then the board scrolls sideways.
  Waiting orders cards by the next check and has no create or drag controls. Dragging a card, or its keyboard drag
  handle, to another column sets that status with `issue.update`; the card moves at once and
  settles to the Server's answer, or springs back on a refusal.
- **New issue** files one in a Project; Owners and Admins manage the label catalog from the band's
  menu.

## The Issue page

The main column shows the code and age, title, description, linked Tasks and pull requests,
sub-issues and activity. Status, priority, assignee, due date and labels sit alongside it on
wide pages and wrap under the title in smaller panes and the drawer. Each edits with
`issue.update` under the Issue's version. The band carries Subscribe and the Issue menu. A pull
request row opens its [page](pull-requests.md).

Activity shows the conversation with changes in context. Select Comments to read just the
discussion. Type a Captain’s `@handle` in a new comment to include them from any Project.
Haus shows the resolved Captain as an inline reference. They can reply on that Issue.
Mentioning them once leaves their subscription unchanged. Editing a comment sends no new alert.

**Proactive work** is on for existing and new Captains. Owners and Admins can pause it in
the Captain's Permissions. Pausing stops new idle pickups. Direct assignments, messages,
work already underway and scheduled reviews continue.

The runner reports its Haus Agent version when connecting. Idle pickup waits for a connected
runner matching the Server’s Agent version so an older runner cannot take work during rollout.
The delivery sweep picks one top-level Todo per idle Captain by priority and age.
Haus checks again under the Server lock before starting work. Pending Inbox items go first.
Linked active work, waits and parked Issues stay out of idle pickup.
A pickup is deduplicated per assignment, including Issues that predate the pilot.

The Activity feed names who assigned the Issue. A receipt row
appears only after that Captain's assignment inbox item is model-visible, and a Task row links to
the live Task only after the Issue is assigned to that Task. A separate compact wait row names the
owner, reason and next check; an open Decision reason links to that person's actual Inbox card.
The assigned Captain or its assigned crew Task can include `--issue <code>` in a Decision.
Haus records one question, one wait and one review together. The default review is 24 hours
later. `--until` overrides that time and `--due` only labels the human deadline.
The review brings the question back to its asker and grants no permission to proceed.
`haus issue wait` can link an existing question by its Decision ID or full Message ID.
The board and list group Issues with active waits under Waiting and exclude them from their
usual lanes. The filter follows the same grouping. The board shows the reason and next check.
Waiting is automatic. Ordinary reminders do not move cards. When the wait clears, the Issue
returns to its underlying workflow state. Reassignment, closure, cancellation or a
closed Decision clears the wait and refreshes the Issue.

## Freshness

Each Issue event has its own stream (`issue.onCreated`, `issue.onUpdated`, `issue.onCommented`,
`issue.onSubscriptionUpdated`, under `hooks/realtime/`), which invalidates the lists and the
details that hold the Issue. A mutation's answer writes the acked Issue into the cached reads
(`hooks/issues/issue-cache.ts`).
